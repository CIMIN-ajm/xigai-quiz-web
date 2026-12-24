#!/usr/bin/env python3
"""
习概刷题网站 V2.2「随身听背」MP3 播客预生成脚本

使用微软 edge-tts（默认音色 zh-CN-XiaoxiaoNeural）将 public/data/chapter-reviews.json
合成为 3 大精华播单 MP3 至 public/audio/podcast/，并输出 public/audio/podcast-manifest.json。

用法：
  python scripts/generate-audio-podcast.py           # 增量生成（跳过已存在且 >2KB 的 MP3）
  python scripts/generate-audio-podcast.py --force   # 强制重新生成全部 MP3
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from datetime import date
from pathlib import Path

try:
    import edge_tts
except ImportError:
    print("ERROR: edge-tts is not installed. Run: python -m pip install edge-tts mutagen", file=sys.stderr)
    sys.exit(1)

try:
    from mutagen.mp3 import MP3
except ImportError:
    MP3 = None

VOICE = "zh-CN-XiaoxiaoNeural"
RATE = "+0%"
MIN_VALID_BYTES = 2048
MAX_CONCURRENCY = 4

ROOT_DIR = Path(__file__).resolve().parent.parent
REVIEWS_PATH = ROOT_DIR / "public" / "data" / "chapter-reviews.json"
AUDIO_DIR = ROOT_DIR / "public" / "audio" / "podcast"
MANIFEST_PATH = ROOT_DIR / "public" / "audio" / "podcast-manifest.json"

CIRCLED_MAP = {
    "①": "第一，",
    "②": "第二，",
    "③": "第三，",
    "④": "第四，",
    "⑤": "第五，",
    "⑥": "第六，",
    "⑦": "第七，",
    "⑧": "第八，",
    "⑨": "第九，",
    "⑩": "第十，",
}

TIER_LABELS = {
    "core": ("核心底盘", "导论至第4章高频核心"),
    "high": ("高权重章", "第6、7、8、11章重点"),
    "standard": ("常规重点", "第5、9、13、17章"),
    "online": ("线上章节", "第10、12、14、15、16章"),
}


def clean_for_speech(text: str) -> str:
    """将书面考点文本清洗为流畅、自然的中文播报口语文本。"""
    if not text:
        return ""
    s = str(text)

    # 1. Remove textbook page annotations and visual tags
    s = re.sub(r"【\s*(?:教材\s*)?P?\d+(?:\s*[—–\-~至、,，]\s*P?\d+)*\s*】", "", s, flags=re.I)
    s = re.sub(r"[（(]\s*(?:教材\s*)?P\s*\d+(?:\s*[—–\-~至、,，]\s*P?\d+)*\s*[）)]", "", s, flags=re.I)
    s = re.sub(r"\[\s*(?:教材\s*)?P\s*\d+(?:\s*[—–\-~至、,，]\s*P?\d+)*\s*\]", "", s, flags=re.I)
    s = re.sub(r"教材\s*第?\s*\d+(?:\s*[—–\-~至]\s*\d+)?\s*页", "", s)
    s = re.sub(r"教材\s*P\s*\d+(?:\s*[—–\-~至、,，]\s*P?\d+)*", "", s, flags=re.I)

    # 2. Simplify bracket tags nicely for listening
    s = re.sub(r"【\s*26\s*级官方[^】]*】", "26级官方强调，", s)
    s = re.sub(r"【\s*理论更新\s*】", "理论更新，", s)
    s = re.sub(r"【\s*课堂(?:强调|补充)?\s*】", "课堂强调，", s)
    s = re.sub(r"[【】]", "", s)

    # 3. Strip markdown formatting chars
    s = re.sub(r"\*\*|`+|#{1,6}\s*|__+", "", s)
    s = s.replace("*", "")

    # 4. Natural spoken symbol replacements
    for ch, spoken in CIRCLED_MAP.items():
        s = s.replace(ch, spoken)
    s = re.sub(r"\s+vs\.?\s+", " 对比 ", s, flags=re.I)
    s = re.sub(r"\s*/\s*", " 与 ", s)
    s = s.replace("→", "，对应 ")
    s = s.replace("=", "等于")
    s = s.replace("＝", "等于")
    s = s.replace("——", "，")
    s = s.replace("—", "至")

    # 5. Remove empty parentheses & normalize punctuation/whitespace
    s = re.sub(r"[（(]\s*[）)]", "", s)
    s = re.sub(r"^\s*[-*•]\s+", "", s, flags=re.M)
    s = re.sub(r"[；;]+", "；", s)
    s = re.sub(r"，{2,}", "，", s)
    s = re.sub(r"。{2,}", "。", s)
    s = re.sub(r"\s*\n+\s*", "。", s)
    s = re.sub(r"[ \t]{2,}", " ", s)
    s = re.sub(r"([，。；：！？])\1+", r"\1", s)
    s = re.sub(r"，。", "。", s)
    s = re.sub(r"。，", "。", s)
    s = s.strip(" ，；、")

    if s and s[-1] not in "。！？":
        s += "。"
    return s


def short_chapter_name(ch_id: str, title: str) -> str:
    clean = clean_for_speech(title).rstrip("。")
    if ch_id == "ch00":
        return clean if "导论" in clean else f"导论，{clean}"
    return clean


def build_tracks(chapters: dict) -> tuple[list[dict], list[dict]]:
    playlists = [
        {
            "id": "a-plus-core",
            "title": "A+ 必背冲刺台",
            "subtitle": "全18章核心必背骨架",
            "engine": "mp3",
        },
        {
            "id": "official-mnemonics",
            "title": "官方新增与口诀台",
            "subtitle": "17条26级新增 + 47条速记口诀",
            "engine": "mp3",
        },
        {
            "id": "traps-busters",
            "title": "高频防坑排雷台",
            "subtitle": "66条易混定语避坑",
            "engine": "mp3",
        },
    ]

    tracks: list[dict] = []
    sorted_ids = sorted(chapters.keys(), key=lambda cid: int(cid[2:]) if cid.startswith("ch") and cid[2:].isdigit() else 999)

    # Playlist 1: a-plus-core (18 episodes, ch00..ch17)
    for ch_id in sorted_ids:
        ch = chapters[ch_id]
        pts = ch.get("highYieldPoints") or []
        a_plus = [p for p in pts if p.get("priority") == "A+"]
        if a_plus:
            selected = a_plus
            sub_label = f"含 {len(selected)} 条 A+ 核心考点"
        else:
            selected = [p for p in pts if p.get("priority") == "A"][:2] or pts[:2]
            sub_label = f"线上重点 · 含 {len(selected)} 条 A 级考点"

        ch_title_clean = short_chapter_name(ch_id, ch.get("chapterTitle", ch_id))
        parts = [f"习概随身听背，{ch_title_clean}。本集精选 {len(selected)} 条必背考点。"]
        for idx, pt in enumerate(selected, start=1):
            p_title = clean_for_speech(pt.get("title", ""))
            p_sum = clean_for_speech(pt.get("summary", ""))
            skel = [clean_for_speech(s) for s in (pt.get("skeleton") or []) if str(s).strip()]
            parts.append(f"第 {idx} 个考点：{p_title}。核心结论：{p_sum}")
            if skel:
                parts.append("记忆骨架：" + " ".join(skel))
        parts.append(f"{ch_title_clean} 播报完毕。")

        script_text = "\n".join(parts)
        tracks.append({
            "id": f"aplus-{ch_id}",
            "playlistId": "a-plus-core",
            "chapterId": ch_id,
            "title": f"{ch.get('chapterTitle', ch_id)}（A+必背）",
            "subtitle": sub_label,
            "file": f"audio/podcast/aplus_{ch_id}.mp3",
            "itemCount": len(selected),
            "scriptText": script_text,
        })

    # Playlist 2: official-mnemonics (3 episodes: official additions + mnemonics part1 + mnemonics part2)
    off_parts = ["习概随身听背，26级官方新增与全会理论更新专辑。"]
    off_count = 0
    for ch_id in sorted_ids:
        ch = chapters[ch_id]
        adds = ch.get("officialAdditions") or []
        if not adds:
            continue
        ch_name = clean_for_speech(ch.get("chapterTitle", ch_id)).rstrip("。")
        for item in adds:
            off_count += 1
            off_parts.append(f"第 {off_count} 条，出自 {ch_name}。{clean_for_speech(item)}")
    off_parts.append(f"以上共 {off_count} 条官方新增理论要点，播报完毕。")

    tracks.append({
        "id": "official-additions",
        "playlistId": "official-mnemonics",
        "chapterId": None,
        "title": "26级官方新增与全会理论更新",
        "subtitle": f"全书汇总 {off_count} 条官方增量",
        "file": "audio/podcast/official_additions.mp3",
        "itemCount": off_count,
        "scriptText": "\n".join(off_parts),
    })

    for part_idx, (label, id_range, fname, tid) in enumerate([
        ("导论至第8章", range(0, 9), "mnemonics_part1.mp3", "mnemonics-part1"),
        ("第9章至第17章", range(9, 18), "mnemonics_part2.mp3", "mnemonics-part2"),
    ], start=1):
        m_parts = [f"习概随身听背，考前速记口诀台，第 {part_idx} 辑，{label}。"]
        m_count = 0
        for num in id_range:
            ch_id = f"ch{num:02d}"
            ch = chapters.get(ch_id)
            if not ch:
                continue
            tips = ch.get("memorizationTips") or []
            if not tips:
                continue
            ch_name = clean_for_speech(ch.get("chapterTitle", ch_id)).rstrip("。")
            m_parts.append(f"{ch_name}。")
            for tip in tips:
                m_count += 1
                m_parts.append(f"口诀 {m_count}：{clean_for_speech(tip)}")
        m_parts.append(f"{label} 共 {m_count} 条速记口诀，播报完毕。")

        tracks.append({
            "id": tid,
            "playlistId": "official-mnemonics",
            "chapterId": None,
            "title": f"考前速记口诀 · {label}",
            "subtitle": f"含 {m_count} 条高频记忆口诀",
            "file": f"audio/podcast/{fname}",
            "itemCount": m_count,
            "scriptText": "\n".join(m_parts),
        })

    # Playlist 3: traps-busters (4 episodes by priorityTier)
    for tier in ("core", "high", "standard", "online"):
        tier_title, tier_desc = TIER_LABELS[tier]
        t_parts = [f"习概随身听背，高频防坑排雷台，{tier_title}，{tier_desc}。"]
        t_count = 0
        for ch_id in sorted_ids:
            ch = chapters[ch_id]
            if ch.get("priorityTier") != tier:
                continue
            traps = ch.get("traps") or []
            if not traps:
                continue
            ch_name = clean_for_speech(ch.get("chapterTitle", ch_id)).rstrip("。")
            for tr in traps:
                t_count += 1
                wrong = clean_for_speech(tr.get("wrong", "")).rstrip("。")
                correct = clean_for_speech(tr.get("correct", "")).rstrip("。")
                note = clean_for_speech(tr.get("note", ""))
                line = (
                    f"第 {t_count} 条防坑，{ch_name}。"
                    f"注意不要写成：{wrong}。"
                    f"教材规范表述是：{correct}。"
                )
                if note:
                    line += f"防坑提示：{note}"
                t_parts.append(line)
        t_parts.append(f"{tier_title} 共 {t_count} 条防坑排雷，播报完毕。")

        tracks.append({
            "id": f"traps-{tier}",
            "playlistId": "traps-busters",
            "chapterId": None,
            "title": f"高频防坑 · {tier_title}",
            "subtitle": f"{tier_desc}（{t_count} 条）",
            "file": f"audio/podcast/traps_{tier}.mp3",
            "itemCount": t_count,
            "scriptText": "\n".join(t_parts),
        })

    return playlists, tracks


def get_mp3_duration_sec(path: Path) -> int:
    if MP3 is not None:
        try:
            audio = MP3(str(path))
            return max(1, int(round(audio.info.length)))
        except Exception:
            pass
    # Fallback estimate for 24kHz/48kbps mono MP3 (~6000 bytes/sec)
    return max(1, int(round(path.stat().st_size / 6000)))


async def synthesize_track(
    sem: asyncio.Semaphore, track: dict, force: bool
) -> dict:
    out_path = ROOT_DIR / "public" / track["file"]
    out_path.parent.mkdir(parents=True, exist_ok=True)

    need_gen = force or (not out_path.exists()) or (out_path.stat().st_size <= MIN_VALID_BYTES)
    if need_gen:
        async with sem:
            last_err = None
            for attempt in range(1, 4):
                try:
                    comm = edge_tts.Communicate(
                        text=track["scriptText"].replace("\n", " "),
                        voice=VOICE,
                        rate=RATE,
                    )
                    await comm.save(str(out_path))
                    if out_path.exists() and out_path.stat().st_size > MIN_VALID_BYTES:
                        last_err = None
                        break
                    last_err = RuntimeError(f"Generated file too small: {out_path}")
                except Exception as exc:
                    last_err = exc
                    await asyncio.sleep(2 * attempt)
            if last_err is not None:
                raise RuntimeError(f"Failed to synthesize {track['id']}: {last_err}")

    size_bytes = out_path.stat().st_size
    duration_sec = get_mp3_duration_sec(out_path)
    status = "GEN" if need_gen else "SKIP"
    print(f"  [{status}] {track['file']} -> {duration_sec}s, {size_bytes/1024:.1f} KB")

    return {
        **track,
        "durationSec": duration_sec,
        "sizeBytes": size_bytes,
    }


async def run(force: bool) -> None:
    if not REVIEWS_PATH.exists():
        print(f"ERROR: Missing {REVIEWS_PATH}", file=sys.stderr)
        sys.exit(1)

    data = json.loads(REVIEWS_PATH.read_text(encoding="utf-8"))
    chapters = data.get("chapters", {})
    playlists, raw_tracks = build_tracks(chapters)

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(MAX_CONCURRENCY)

    print(f"🎙️ Generating {len(raw_tracks)} podcast tracks with {VOICE} (force={force})...")
    tasks = [synthesize_track(sem, t, force) for t in raw_tracks]
    done_tracks = await asyncio.gather(*tasks)

    total_sec = sum(t["durationSec"] for t in done_tracks)
    total_bytes = sum(t["sizeBytes"] for t in done_tracks)

    manifest = {
        "schemaVersion": "1.0",
        "voice": VOICE,
        "updatedAt": date.today().isoformat(),
        "totalTracks": len(done_tracks),
        "totalDurationSec": total_sec,
        "totalSizeBytes": total_bytes,
        "playlists": playlists,
        "tracks": done_tracks,
    }

    MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(
        f"\n✨ Done! {len(done_tracks)} tracks | "
        f"total duration: {total_sec // 60}m {total_sec % 60}s | "
        f"total size: {total_bytes / (1024 * 1024):.2f} MB"
    )
    print(f"   Manifest: {MANIFEST_PATH.relative_to(ROOT_DIR)}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate Xigai audio podcast MP3s via edge-tts")
    parser.add_argument("--force", action="store_true", help="Regenerate all MP3 files even if present")
    args = parser.parse_args()
    asyncio.run(run(args.force))


if __name__ == "__main__":
    main()
