// SWALLOW 람다 엔진 — 그림·화면과 무관한 순수 로직.
// 항은 드브루인 인덱스로 표현한다(변수 이름 없음 → α-변환·변수 포획 문제 없음).
//   { t: 'var', i }        핏줄 끝의 빈 자리 (i = 몇 겹 바깥 입에 묶였는지)
//   { t: 'lam', b }        입 하나 + 몸
//   { t: 'app', f, a }     f가 a를 삼키는 중
//   { t: 'con', c }        자유 상수(원시 핵 A·B, 쌍 껍질 P, 감싸기 껍질 S 등)
// 브라우저에서는 window.SwallowEngine, Node에서는 module.exports.
(function (root) {
  'use strict';

  const LIMITS = { steps: 200, nodes: 48 };

  // 원시 생성자가 받을 수 있는 자리 수. 0이면 입이 없다.
  const ARITY = { A: 0, B: 0, P: 2, S: 1 };

  const V = (i) => ({ t: 'var', i });
  const L = (b) => ({ t: 'lam', b });
  const C = (c) => ({ t: 'con', c });
  const app = (f, ...args) => args.reduce((acc, a) => ({ t: 'app', f: acc, a }), f);

  // 바깥 깊이 cutoff 이상인 빈 자리를 d만큼 민다.
  function shift(term, d, cutoff = 0) {
    switch (term.t) {
      case 'var': return term.i >= cutoff ? V(term.i + d) : term;
      case 'lam': return L(shift(term.b, d, cutoff + 1));
      case 'app': return { t: 'app', f: shift(term.f, d, cutoff), a: shift(term.a, d, cutoff) };
      default: return term;
    }
  }

  // 깊이 j의 빈 자리에 s를 채운다.
  function subst(term, j, s) {
    switch (term.t) {
      case 'var': return term.i === j ? s : term;
      case 'lam': return L(subst(term.b, j + 1, shift(s, 1)));
      case 'app': return { t: 'app', f: subst(term.f, j, s), a: subst(term.a, j, s) };
      default: return term;
    }
  }

  // (λ.b) a → b[0 := a]
  function beta(lam, arg) {
    return shift(subst(lam.b, 0, shift(arg, 1)), -1);
  }

  // 정규 순서(가장 바깥·왼쪽 먼저) 한 걸음. 환원할 곳이 없으면 null.
  // path는 환원된 자리(화면 연출용): 'f' | 'a' | 'b' 의 배열.
  function step(term, path = []) {
    if (term.t === 'app') {
      if (term.f.t === 'lam') return { term: beta(term.f, term.a), path };
      const f = step(term.f, path.concat('f'));
      if (f) return { term: { t: 'app', f: f.term, a: term.a }, path: f.path };
      const a = step(term.a, path.concat('a'));
      if (a) return { term: { t: 'app', f: term.f, a: a.term }, path: a.path };
      return null;
    }
    if (term.t === 'lam') {
      const b = step(term.b, path.concat('b'));
      return b ? { term: L(b.term), path: b.path } : null;
    }
    return null;
  }

  function size(term) {
    switch (term.t) {
      case 'lam': return 1 + size(term.b);
      case 'app': return 1 + size(term.f) + size(term.a);
      default: return 1;
    }
  }

  // 드브루인 표현에서는 구조가 같으면 곧 α-동치다.
  function key(term) {
    switch (term.t) {
      case 'var': return '#' + term.i;
      case 'con': return term.c;
      case 'lam': return '\\' + key(term.b);
      case 'app': return '(' + key(term.f) + ' ' + key(term.a) + ')';
    }
  }
  const equal = (x, y) => key(x) === key(y);

  // 끝까지 자동 연쇄 환원.
  // status: 'normal'(소화 끝) | 'loop'(같은 모양 되풀이) | 'overflow'(크기 상한) | 'steps'(걸음 상한)
  // trace: 걸음마다의 항과 환원 자리(화면이 한 걸음씩 연출할 때 쓴다)
  function evaluate(term, opts = {}) {
    const maxSteps = opts.steps ?? LIMITS.steps;
    const maxNodes = opts.nodes ?? LIMITS.nodes;
    const loopRepeats = opts.loopRepeats ?? 4;
    const trace = [{ term, path: null }];
    const seen = new Map([[key(term), 1]]);
    let cur = term;
    for (let n = 0; n < maxSteps; n++) {
      const r = step(cur);
      if (!r) return { status: 'normal', term: cur, steps: n, trace };
      cur = r.term;
      trace.push(r);
      if (size(cur) > maxNodes) return { status: 'overflow', term: cur, steps: n + 1, trace };
      const k = key(cur);
      const count = (seen.get(k) || 0) + 1;
      seen.set(k, count);
      if (count >= loopRepeats) return { status: 'loop', term: cur, steps: n + 1, trace };
    }
    return { status: 'steps', term: cur, steps: maxSteps, trace };
  }

  // 머리(가장 왼쪽 함수 자리)와 이미 받은 인자 수.
  function spine(term) {
    let n = 0;
    while (term.t === 'app') { term = term.f; n++; }
    return { head: term, args: n };
  }

  // 이 개체에 입이 있는가(무언가를 삼킬 수 있는가).
  // 입이 없는 것: 원시 핵, 자리가 다 찬 껍질, 머리가 빈 자리인 것.
  function hasMouth(term) {
    if (term.t === 'lam') return true;
    const { head, args } = spine(term);
    if (head.t === 'con') return args < (ARITY[head.c] ?? 0);
    return false;
  }

  // 먹이기: eater의 입에 food를 넣고 끝까지 환원한다.
  function feed(eater, food, opts) {
    return evaluate({ t: 'app', f: eater, a: food }, opts);
  }

  // 사람이 읽는 표기(디버그·검증 보고용). 변수는 바깥부터 x, y, z...
  function show(term, names = []) {
    const pick = (d) => 'xyzuvwpqrs'[d] || ('v' + d);
    switch (term.t) {
      case 'var': return names[names.length - 1 - term.i] ?? ('?' + term.i);
      case 'con': return term.c;
      case 'lam': {
        const n = pick(names.length);
        return 'λ' + n + '.' + show(term.b, names.concat(n));
      }
      case 'app': {
        const f = term.f.t === 'lam' ? '(' + show(term.f, names) + ')' : show(term.f, names);
        const a = term.a.t === 'con' || term.a.t === 'var' ? show(term.a, names) : '(' + show(term.a, names) + ')';
        return f + ' ' + a;
      }
    }
  }

  const api = { LIMITS, ARITY, V, L, C, app, shift, subst, beta, step, size, key, equal, evaluate, spine, hasMouth, feed, show };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SwallowEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
