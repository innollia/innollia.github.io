"""쇠판 위키 파일의 새 메모를 메모 연대기에 합친다(이 PC에서 실행, 결과의 공개분만 git에 넣는다).

사용법: python tools/build_chronicle.py [쇠판 폴더]   (기본 C:\\Users\\fixme\\life-wiki\\쇠판)
입력: 쇠판 폴더의 기록/*.md, 판/*.md, static/chronicle/data.json
결과: data.json을 스냅샷(2026-09-27에 굳힌 739편) + 지금 공개할 새 메모로 다시 쓴다. 위키는 읽기만 한다.
그림은 tools/chronicle_images_ok.txt에 이름이 있는 것만 static/chronicle/img/dc/에 webp로 넣는다.

쇠판은 2026-12-22에 노션에서 위키 파일로 옮겼다. 위키는 이 PC에만 있으므로 배포(Actions)가 아니라 여기서 만든다.
기본은 공개다. 기록의 `블로그` 값이 봉인/비공개면 그대로 따른다.
DEFAULT_FROM 앞의 글은 값을 적은 것만 들어간다.
규칙과 이유는 docs/chronicle-notion.md에 있다.
"""
import hashlib, io, json, os, re, sys
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote

DATA = Path('static/chronicle/data.json')
IMG_DIR = Path('static/chronicle/img/dc')
# 그림은 사람이 보고 통과시킨 것만 싣는다(복구 키 화면이 나간 일 뒤로, 2026-11-22). 한 줄에 그림 이름 하나
IMG_OK = Path('tools/chronicle_images_ok.txt')
IMG_SIDE = 1000
WIKI = Path(os.environ.get('CHRONICLE_WIKI', r'C:\Users\fixme\life-wiki\쇠판'))
IMG_EXT = ('.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp')
PUBLIC, SEALED, PRIVATE = '공개', '봉인', '비공개'
# 스냅샷에 든 마지막 메모의 다음 날. 이 앞의 글은 스냅샷이 맡으므로 다시 넣지 않는다
CUTOFF = '2026-09-27T00:00'
# 기본 공개로 바꾼 날. 이 앞의 글은 공개를 전제로 쓰지 않았으므로 표시가 있어야 나간다
DEFAULT_FROM = '2026-11-05T00:00'
KST = timezone(timedelta(hours=9))
TOPIC = {'공부': '공부·지식', '입시': '공부·지식', '자기이해': '생각', '질문': '생각', '아이디어': '생각', '생활': '일상'}
# 서명이 든 주소는 공개 페이지에 남기지 않는다
IMAGE = re.compile(r'!\[[^\]]*\]\([^)]*(?:\)|$)', re.M)
# 비밀번호·키로 보이는 메모는 표시가 공개여도 싣지 않는다(기본 공개로 비밀번호가 나간 일 뒤로, 2026-11-22)
SECRET = re.compile(r'비번|비밀\s*번호|패스워드|password|passwd|\bpw\b|복구\s*키|recovery\s*key|인증\s*번호|\botp\b|시드\s*문구|seed\s*phrase|api[_ -]?key|secret|토큰|token', re.I)
# 그림만 올린 메시지의 자리표시. 그림이 따로 붙으므로 글에서는 뺀다
PLACEHOLDER = re.compile(r'^\((?:그림|파일)\)$', re.M)
WIKILINK = re.compile(r'\[\[([^\]|]+)(?:\|([^\]]+))?\]\]')
SIGNED = re.compile(r'https?://(?:cdn\.discordapp\.com|media\.discordapp\.net|[\w.-]*amazonaws\.com|file\.notion\.so)/\S*')


def to_kst(value):
    """기록일을 연대기 시각 형식(KST, 분까지)으로"""
    # 위키로 옮기며 기간은 "시작 → 끝" 글이 됐다. 시작만 쓴다
    value = (value or '').split('→')[0].strip()
    if not value:
        return ''
    if len(value) == 10:
        return value + 'T00:00'
    return datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(KST).strftime('%Y-%m-%dT%H:%M')


def clean(text):
    text = PLACEHOLDER.sub('', SIGNED.sub('', IMAGE.sub('', text or '')))
    # 위키 링크 [[문서|보이는 말]]은 보이는 말만 남긴다
    text = WIKILINK.sub(lambda m: m.group(2) or m.group(1), text)
    return re.sub(r'\n{3,}', '\n\n', text).strip()


def combine(prop, block):
    """`원문` 칸과 본문을 합친다. 포럼 동기화의 combineRecordBody와 같은 규칙"""
    prop, block = (prop or '').strip(), (block or '').strip()
    if not prop or not block:
        return prop or block
    a, b = (re.sub(r'\s+', '', s) for s in (prop, block))
    if b in a:
        return prop
    if a in b:
        return block
    return prop + '\n\n' + block


def visibility(record, ledgers):
    """기록의 칸이 먼저, 비었으면 판의 칸을 따른다. 둘 다 비면 DEFAULT_FROM부터 공개"""
    if record['blog'] in (PUBLIC, SEALED, PRIVATE):
        return record['blog']
    marks = [ledgers[i]['blog'] for i in record['ledgers'] if i in ledgers]
    for mark in (PRIVATE, SEALED, PUBLIC):
        if mark in marks:
            return mark
    return PUBLIC if to_kst(record['when']) >= DEFAULT_FROM else PRIVATE


def entry_for(record, ledgers, text, images=()):
    when = to_kst(record['when'])
    item = {
        'id': hashlib.sha1(record['id'].encode()).hexdigest()[:10],
        's': 'dc', 't': when, 'cf': 'x', 'b': '쇠판에 적은 시각', 'c': when, 'n': len(text),
    }
    if visibility(record, ledgers) == SEALED:
        # 예전 봉인과 달리 암호문도 싣지 않는다. 뷰어는 z가 있는지만 본다
        item['z'] = '1'
        return item
    board = next((ledgers[i] for i in record['ledgers'] if i in ledgers), None)
    item.update(ti=clean(record['title']) or text.split('\n')[0][:60] or '(그림)', tp=TOPIC.get(record['type'], '기타'), bd=text)
    if images:
        item['im'] = list(images)
    item['p'] = '쇠판 / ' + board['title'] if board else '쇠판'
    if board:
        item['st'] = board['title']
        if board['tags']:
            item['tg'] = board['tags']
    return item


def wanted(record, ledgers):
    return (visibility(record, ledgers) != PRIVATE and not record['archived'] and record['status'] != 'deleted_on_discord'
            and to_kst(record['when']) >= CUTOFF)


def merge(base, records, ledgers, read_body, read_images=lambda r: []):
    """스냅샷에 새 메모를 더한 새 data.json. read_body·read_images(record)는 공개할 메모에만 불린다"""
    fresh = []
    for record in records:
        if not wanted(record, ledgers):
            continue
        text = clean(combine(record['text'], read_body(record)))
        sealed = visibility(record, ledgers) == SEALED
        boards = ' '.join(ledgers[i]['title'] for i in record['ledgers'] if i in ledgers)
        # 판 이름도 본다("비밀번호" 판의 메모는 그 판에 적은 것만으로 실마리가 된다)
        if not sealed and SECRET.search(record['title'] + '\n' + text + '\n' + boards):
            print(f"비밀로 보이는 말이 있어 뺀 메모: {record.get('path', record['id'])} (`블로그`를 봉인/비공개로 적으면 이 줄이 사라진다)")
            continue
        # 봉인은 크기만 실으니 그림을 받지 않는다
        images = [] if sealed else read_images(record)
        if text or images:
            fresh.append(entry_for(record, ledgers, text, images))
    entries = sorted(base['entries'] + fresh, key=lambda e: e['t'])
    stats = dict(base['stats'], n=len(entries), imgs=base['stats'].get('imgs', 0) + sum(len(e.get('im', [])) for e in fresh), sealed=sum('z' in e for e in entries),
                 src=dict(Counter(e['s'] for e in entries)), chars=sum(e['n'] for e in entries),
                 first=entries[0]['t'], last=entries[-1]['t'])
    return dict(base, gen=datetime.now(KST).strftime('%Y-%m-%dT%H:%M'), stats=stats, entries=entries,
                heat=dict(sorted(Counter(e['t'][:10] for e in entries).items())))


# 같은 이름 문서는 위키로 옮기며 끝에 "(6자리)"가 붙었다. 보이는 이름에서는 뗀다
DUP = re.compile(r' \([0-9a-f]{6}\)$')
FRONT = re.compile(r'\A---\n(.*?)\n---\n?', re.S)
LINK = re.compile(r'\[\[([^\]|#]+)')
LOCAL_IMAGE = re.compile(r'!\[[^\]]*\]\(([^)]+)\)')


def front(text):
    """위키 파일의 frontmatter(값은 JSON이거나 그냥 글)와 그 뒤 본문"""
    text = text.replace('\r\n', '\n')
    m = FRONT.match(text)
    if not m:
        return {}, text
    meta = {}
    for line in m.group(1).splitlines():
        if ':' not in line:
            continue
        key, value = line.split(':', 1)
        key, value = key.strip().strip('"'), value.strip()
        try:
            meta[key] = json.loads(value)
        except ValueError:
            meta[key] = value
    return meta, text[m.end():]


def split_title(body, fallback):
    """첫 `# 제목` 줄을 제목으로 떼고 나머지를 본문으로"""
    m = re.match(r'\s*#\s+(.*)\n?', body)
    if m:
        return m.group(1).strip(), body[m.end():].strip()
    return fallback, body.strip()


def page_id(meta, path):
    """연대기 id를 노션 시절과 같게 두려고 노션 id(대시 붙인 꼴)를 먼저 쓴다"""
    nid = str(meta.get('notion_id') or '').replace('-', '')
    if len(nid) == 32:
        return f'{nid[:8]}-{nid[8:12]}-{nid[12:16]}-{nid[16:20]}-{nid[20:]}'
    if meta.get('discord_message_id'):
        return 'discord:' + str(meta['discord_message_id'])
    return 'wiki:' + path.stem


def read_ledger(path):
    meta, _ = front(path.read_text(encoding='utf-8'))
    tags = meta.get('discord_tags') or []
    title = DUP.sub('', path.stem)
    return {'title': title, 'blog': str(meta.get('블로그') or ''), 'tags': tags if isinstance(tags, list) else []}


def read_record(path):
    meta, body = front(path.read_text(encoding='utf-8'))
    title, body = split_title(body, path.stem)
    title = DUP.sub('', title)
    links = meta.get('쇠판') or []
    return {
        'id': page_id(meta, path), 'title': title, 'text': str(meta.get('원문') or ''), 'body': body,
        'blog': str(meta.get('블로그') or ''), 'type': str(meta.get('유형') or ''), 'status': str(meta.get('sync_status') or ''),
        'when': str(meta.get('기록일') or meta.get('만든날') or ''),
        'ledgers': [m for link in (links if isinstance(links, list) else [links]) for m in LINK.findall(str(link))],
        'archived': False, 'path': path,
    }


def image_files(record):
    """본문이 상대 경로로 가리키는 그림 파일. 위키 밖이나 없는 파일은 빼고, 주소(http)는 쓰지 않는다"""
    out = []
    for target in LOCAL_IMAGE.findall(record.get('body', '')):
        target = unquote(target.split(' ')[0])
        if '://' in target or not target.lower().endswith(IMG_EXT):
            continue
        path = (record['path'].parent / target).resolve()
        if path.is_file():
            out.append(path)
    return out


def image_name(path):
    """그림 파일 내용으로 이름을 짓는다. 위키에서 자리를 옮겨도 이름이 그대로다"""
    return hashlib.sha1(Path(path).read_bytes()).hexdigest()[:10] + '.webp'


def approved():
    if not IMG_OK.exists():
        return set()
    return {line.split('#')[0].strip() for line in IMG_OK.read_text(encoding='utf-8').splitlines()} - {''}


def save_image(name, data):
    """그림을 긴 변 IMG_SIDE 이하 webp로 저장하고 [경로, 폭, 높이]를 돌려준다"""
    from PIL import Image
    image = Image.open(io.BytesIO(data))
    image.load()
    if image.mode not in ('RGB', 'RGBA'):
        image = image.convert('RGBA' if 'A' in image.getbands() or 'transparency' in image.info else 'RGB')
    image.thumbnail((IMG_SIDE, IMG_SIDE))
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    image.save(IMG_DIR / name, 'WEBP', quality=80)
    return [f'img/dc/{name}', image.width, image.height]


def read_images(record, ok=None):
    ok = approved() if ok is None else ok
    saved = []
    for path in image_files(record):
        name = image_name(path)
        if name not in ok:
            # 이름만 남긴다. 블로그 세션이 그림을 보고 통과시키면 IMG_OK에 넣는다
            print(f'검토 대기 그림: {name} ({path})')
            continue
        try:
            saved.append(save_image(name, path.read_bytes()))
        except (OSError, ValueError) as err:
            # 그림 하나가 안 돼도 글은 싣는다
            print(f'그림 못 읽음({path.name}): {type(err).__name__}')
    return saved


def snapshot(data):
    """지난번에 더한 쇠판 메모를 빼서 스냅샷만 남긴다. 그래서 몇 번 돌려도 결과가 같다"""
    old = [e for e in data['entries'] if e['s'] == 'dc' and e['t'] >= CUTOFF]
    keep = [e for e in data['entries'] if not (e['s'] == 'dc' and e['t'] >= CUTOFF)]
    imgs = data['stats'].get('imgs', 0) - sum(len(e.get('im', [])) for e in old)
    return dict(data, entries=keep, stats=dict(data['stats'], imgs=imgs))


def main(wiki=None):
    wiki = Path(wiki) if wiki else WIKI
    if not (wiki / '기록').is_dir():
        print(f'쇠판 위키가 없음({wiki}): 연대기는 그대로 둔다')
        return 1
    base = snapshot(json.loads(DATA.read_text(encoding='utf-8')))
    ledgers = {p.stem: read_ledger(p) for p in (wiki / '판').glob('*.md')}
    records = [read_record(p) for p in sorted((wiki / '기록').glob('*.md'))]
    ok = approved()
    merged = merge(base, records, ledgers, lambda r: r['body'], lambda r: read_images(r, ok))
    DATA.write_text(json.dumps(merged, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f"연대기: 스냅샷 {len(base['entries'])}편 + 새 메모 {len(merged['entries']) - len(base['entries'])}편")


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:]))
