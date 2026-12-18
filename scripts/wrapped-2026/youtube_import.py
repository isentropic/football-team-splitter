"""Snapshot public channel uploads; keep duration separate from audience watch time."""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import urllib.request

ROOT = Path(__file__).resolve().parents[2] / "public/wrapped-2026"
PRIVATE = Path(__file__).resolve().parent / ".private"
CHANNEL = "https://www.youtube.com/@azamatbekmyrzakmatov3527/videos"


def walk(value, key):
    if isinstance(value, dict):
        if key in value:
            yield value[key]
        for child in value.values():
            yield from walk(child, key)
    elif isinstance(value, list):
        for child in value:
            yield from walk(child, key)


def parse_videos(data):
    for video in walk(data, "lockupViewModel"):
        if video.get("contentType") != "LOCKUP_CONTENT_TYPE_VIDEO":
            continue
        meta = video.get("metadata", {}).get("lockupMetadataViewModel", {})
        title = meta.get("title", {}).get("content", "")
        date = re.search(r"(202\d)[ ._/-]?(\d{2})[ ._/-]?(\d{2})", title)
        badges = list(walk(video.get("contentImage", {}), "thumbnailBadgeViewModel"))
        duration = next((v.get("text", "") for v in badges if re.fullmatch(r"[\d:]+", v.get("text", ""))), "")
        if not duration:
            continue
        seconds = 0
        for part in duration.split(":"):
            seconds = seconds * 60 + int(part)
        parts = list(walk(meta.get("metadata", {}), "metadataParts"))
        views_text = parts[0][0].get("text", {}).get("content", "") if parts and parts[0] else ""
        views = int(views_text.replace(",", "")) if views_text.replace(",", "").isdigit() else None
        yield {"id": video["contentId"], "title": title, "date": "-".join(date.groups()) if date else None,
               "seconds": seconds, "duration": duration, "views": views}


def main():
    req = urllib.request.Request(CHANNEL, headers={"Accept-Language": "en-US,en;q=0.9"})
    with urllib.request.urlopen(req, timeout=30) as response:
        html = response.read().decode()
    marker = "var ytInitialData = "
    data, _ = json.JSONDecoder().raw_decode(html.split(marker, 1)[1])
    configs = []
    for match in re.finditer(r"ytcfg\.set\(", html):
        try:
            value = json.JSONDecoder().raw_decode(html[match.end():])[0]
            if isinstance(value, dict):
                configs.append(value)
        except json.JSONDecodeError:
            pass
    config = {k: v for item in configs for k, v in item.items()}
    context = config.get("INNERTUBE_CONTEXT", {})
    context.setdefault("client", {}).update({"hl": "en", "gl": "US"})
    videos, seen_tokens = {}, set()
    complete = False
    for page in range(60):
        for video in parse_videos(data):
            videos[video["id"]] = video
        items = list(walk(data, "continuationItemRenderer"))
        tokens = [command.get("token") for item in items for command in walk(item, "continuationCommand")]
        token = next((t for t in tokens if t and t not in seen_tokens), None)
        if not token:
            complete = True
            break
        seen_tokens.add(token)
        request = urllib.request.Request("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
            data=json.dumps({"context": context, "continuation": token}).encode(),
            headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US"})
        with urllib.request.urlopen(request, timeout=30) as response:
            data = json.load(response)
    eligible = [v for v in videos.values() if v["date"] and v["date"].startswith("2026-") and "nomad" in v["title"].lower()]
    eligible.sort(key=lambda v: (v["date"], v["id"]))
    output = {"channel": CHANNEL, "snapshot_at": datetime.now(timezone.utc).isoformat(), "complete": complete,
              "videos": eligible, "total_scanned": len(videos), "scope": "Public Videos-tab uploads with Nomads and a 2026 session date in the title. Durations include any overlapping footage; Shorts and private videos excluded."}
    (ROOT / "youtube.json").write_text(json.dumps(output, ensure_ascii=False, indent=2))
    print(json.dumps({"scanned": len(videos), "eligible": len(eligible), "seconds": sum(v["seconds"] for v in eligible), "complete": complete, "pages": page + 1}))


if __name__ == "__main__":
    main()
