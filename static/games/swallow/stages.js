// SWALLOW 스테이지 데이터 (계획서 3절).
// items: 화면에 놓이는 개체. supply 'one' = 한정 1개, 'nest' = 둥지(끌어내면 복제본).
// goal: 목표 실루엣 항 (loop 스테이지는 goal 대신 goalKind: 'loop').
// required: 개념을 썼다고 볼 수 있으려면 정답 경로에서 반드시 삼켜지거나 먹여져야 하는 개체 id.
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.SwallowEngine;
  const { V, L, C, app } = E;

  const A = C('A'), B = C('B'), P = C('P'), S = C('S');
  const I = L(V(0));                          // λx. x (샌드박스 전용)
  const PASS_S = L(app(S, V(0)));             // λx. S x
  const K_B = L(B);                           // λx. B
  const DUP = L(app(P, V(0), V(0)));          // λx. P x x
  const CURRY = L(L(app(P, V(1), V(0))));     // λx. λy. P x y
  const H = L(app(V(0), A));                  // λf. f A
  const TWO = L(L(app(V(1), app(V(1), V(0))))); // λf. λx. f (f x)
  const OMEGA = L(app(V(0), V(0)));           // λx. x x
  const OMEGA3 = L(app(V(0), V(0), V(0)));    // λx. x x x

  const STAGES = [
    // 1스테이지: 순수 항등(λx.x)은 목표 A가 처음부터 화면에 있어 지름길이 생긴다(검증기 FAIL).
    // 그래서 핏줄 1갈래가 S 껍질 안 빈 자리로 이어진 전달 개체로 바꿨다(회의 합의 (e)).
    { id: 1, name: '전달', items: [
        { id: 'pass', term: PASS_S, supply: 'one' },
        { id: 'A', term: A, supply: 'one' }],
      goal: app(S, A), required: ['pass'] },
    { id: 2, name: '소멸', items: [
        { id: 'kB', term: K_B, supply: 'one' },
        { id: 'A', term: A, supply: 'one' }],
      goal: B, required: ['kB'] },
    { id: 3, name: '복제', items: [
        { id: 'dup', term: DUP, supply: 'one' },
        { id: 'A', term: A, supply: 'one' }],
      goal: app(P, A, A), required: ['dup'] },
    { id: 4, name: '중첩 입', items: [
        { id: 'curry', term: CURRY, supply: 'one' },
        { id: 'A', term: A, supply: 'one' },
        { id: 'B', term: B, supply: 'one' }],
      goal: app(P, A, B), required: ['curry', 'A', 'B'] },
    { id: 5, name: '대리 삼킴', items: [
        { id: 'H', term: H, supply: 'one' },
        { id: 'dup', term: DUP, supply: 'one' },
        { id: 'kB', term: K_B, supply: 'one' }],
      goal: app(P, A, A), required: ['H', 'dup'] },
    { id: 6, name: '두 번 먹이기', items: [
        { id: 'two', term: TWO, supply: 'one' },
        { id: 'S', term: S, supply: 'one' },
        { id: 'A', term: A, supply: 'one' }],
      goal: app(S, app(S, A)), required: ['two'] },
    { id: 7, name: '끝없는 고리', items: [
        { id: 'omega', term: OMEGA, supply: 'nest' },
        { id: 'A', term: A, supply: 'nest' }],
      goalKind: 'loop', required: ['omega'] },
  ];

  const SANDBOX = { id: 'sandbox', items: [
      { id: 'id', term: I, supply: 'nest' }, { id: 'kB', term: K_B, supply: 'nest' },
      { id: 'dup', term: DUP, supply: 'nest' }, { id: 'curry', term: CURRY, supply: 'nest' },
      { id: 'H', term: H, supply: 'nest' }, { id: 'two', term: TWO, supply: 'nest' },
      { id: 'omega', term: OMEGA, supply: 'nest' }, { id: 'omega3', term: OMEGA3, supply: 'nest' },
      { id: 'A', term: A, supply: 'nest' }, { id: 'B', term: B, supply: 'nest' },
      { id: 'P', term: P, supply: 'nest' }, { id: 'S', term: S, supply: 'nest' }] };

  SANDBOX.items.push({ id: 'pass', term: PASS_S, supply: 'nest' });

  const api = { STAGES, SANDBOX, terms: { A, B, P, S, I, PASS_S, K_B, DUP, CURRY, H, TWO, OMEGA, OMEGA3 } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SwallowStages = api;
})(typeof window !== 'undefined' ? window : globalThis);
