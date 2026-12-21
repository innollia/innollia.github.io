"""연대기를 위키에서 다시 만들어 블로그에 올린다(이 PC의 예약 작업이 몇 시간마다 실행).

사용법: python tools/publish_chronicle.py
- 다른 세션이 쓰는 블로그 폴더는 건드리지 않는다. 이 작업만 쓰는 사본(WORK)을 원격 main에 맞춘 뒤 거기서 만든다.
- 바뀐 것이 있을 때만 data.json과 승인된 그림만 커밋해 올린다. 그사이 원격이 앞서 있으면 맞추고 한 번 더 한다.
- 기록은 LOG에 남긴다(비밀이 나올 수 있는 글 내용은 남기지 않는다).
"""
import json, os, subprocess, sys
from datetime import datetime
from pathlib import Path

REPO = 'https://github.com/innollia/innollia.github.io.git'
WORK = Path(os.environ.get('CHRONICLE_WORK', Path.home() / '.all-tomorrow' / 'chronicle-build' / 'innollia.github.io'))
LOG = WORK.parent / 'publish.log'
PUSH = ['git', '-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'push', 'origin', 'HEAD:main']
# 한 번에 이보다 많이 줄면 위키가 고쳐지는 중이라고 보고 올리지 않는다
DROP_LIMIT = 3
PATHS = ['static/chronicle/data.json', 'static/chronicle/img/dc']


def log(msg):
    WORK.parent.mkdir(parents=True, exist_ok=True)
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write(f'{datetime.now():%Y-%m-%d %H:%M} {msg}\n')


def git(*args, check=True):
    env = dict(os.environ, GIT_TERMINAL_PROMPT='0')
    return subprocess.run(['git', *args] if args[0] != 'git' else list(args), cwd=WORK, env=env, check=check,
                          capture_output=True, text=True, encoding='utf-8', errors='replace')


def sync():
    if not (WORK / '.git').exists():
        WORK.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(['git', 'clone', '-q', REPO, str(WORK)], check=True)
    git('fetch', '-q', 'origin', 'main')
    # 이 사본은 이 작업만 쓴다. 원격과 똑같이 맞춘다
    git('checkout', '-q', '-B', 'main', 'origin/main')
    git('reset', '-q', '--hard', 'origin/main')
    git('clean', '-q', '-fd', '--', *PATHS)


def build():
    got = subprocess.run([sys.executable, 'tools/build_chronicle.py'], cwd=WORK, capture_output=True, text=True,
                         encoding='utf-8', errors='replace', env=dict(os.environ, PYTHONIOENCODING='utf-8'))
    last = (got.stdout.strip().splitlines() or ['(출력 없음)'])[-1]
    if got.returncode:
        raise RuntimeError(f'만들기 실패: {last} {got.stderr.strip()[-300:]}')
    held = sum('검토 대기 그림' in line for line in got.stdout.splitlines())
    left = sum('비밀로 보이는 말' in line for line in got.stdout.splitlines())
    return f'{last} / 검토 대기 그림 {held} / 비밀 걸러 뺀 메모 {left}'


def publish():
    sync()
    summary = build()
    # 만든 시각(gen)만 바뀐 것은 올리지 않는다
    old = json.loads(git('show', 'HEAD:' + PATHS[0]).stdout)
    new = json.loads((WORK / PATHS[0]).read_text(encoding='utf-8'))
    if dict(old, gen='') == dict(new, gen=''):
        git('checkout', '-q', 'HEAD', '--', PATHS[0])
    # 위키를 다른 세션이 옮기는 중에 읽으면 메모가 한꺼번에 빠져 보인다. 크게 줄면 올리지 않고 다음 차례를 기다린다
    fresh = lambda d: sum(e['s'] == 'dc' and e['t'] >= '2026-09-27' for e in d['entries'])
    if fresh(new) < fresh(old) - DROP_LIMIT:
        git('checkout', '-q', 'HEAD', '--', PATHS[0])
        raise RuntimeError(f'쇠판 메모가 {fresh(old)}편에서 {fresh(new)}편으로 줄어 올리지 않음(위키를 고치는 중일 수 있음)')
    git('add', '-A', '--', *[p for p in PATHS if (WORK / p).exists()])
    if not git('diff', '--cached', '--quiet', check=False).returncode:
        return f'바뀐 것 없음 ({summary})'
    git('commit', '-q', '-m',
        '연대기: 쇠판 위키에서 새 메모 반영(예약 작업)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')
    pushed = git(*PUSH, check=False)
    if pushed.returncode:
        raise RuntimeError('올리기 거절: ' + pushed.stderr.strip()[-300:])
    return f'올림 {git("rev-parse", "--short", "HEAD").stdout.strip()} ({summary})'


def main():
    for attempt in (1, 2):
        if attempt == 2:
            import time
            time.sleep(60)
        try:
            log(publish())
            return 0
        except (RuntimeError, subprocess.CalledProcessError) as err:
            detail = getattr(err, 'stderr', '') or ''
            log(f'실패 {attempt}번째: {err} {detail.strip()[-300:]}')
    return 1


if __name__ == '__main__':
    sys.exit(main())
