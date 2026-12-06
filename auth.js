/* 훼이맵 회원 기능 공통 — 로그인 · 로그아웃 · 저장
 * 필요한 것: (1) supabase-js 라이브러리  (2) auth-config.js  를 이 파일보다 먼저 불러오기
 * 다른 파일에서는 window.FM 으로 사용합니다.
 */
(function(){
  'use strict';
  const cfg = window.FM_AUTH_CONFIG;
  const ok = !!(window.supabase && cfg && cfg.url && cfg.key);
  const sb = ok ? window.supabase.createClient(cfg.url, cfg.key, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  }) : null;

  // 로그인 후 돌아갈 주소는 "이 사이트 안의 경로"만 허용 (다른 사이트로 튕기는 공격 방지)
  function safeNext(n){
    if (typeof n !== 'string' || !n.startsWith('/') || n.startsWith('//') || /[\\\s]/.test(n)) return '/';
    if (/^\/login\.html/.test(n)) return '/';
    return n.slice(0, 300);
  }
  const here = () => location.pathname + location.search + location.hash;
  const loginUrl = next => '/login.html?next=' + encodeURIComponent(safeNext(next || here()));

  async function getSession(){
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data.session || null;
  }
  // 서버에 다시 물어서 확인한 사용자 (마이페이지 등 중요한 곳에서 사용)
  async function getUser(){
    if (!sb) return null;
    const { data, error } = await sb.auth.getUser();
    return error ? null : data.user;
  }
  async function getProfile(){
    if (!sb) return null;
    const s = await getSession(); if (!s) return null;
    const { data } = await sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    return data;
  }
  const hasConsent = p => !!(p && p.agreed_terms_at && p.agreed_privacy_at);

  async function signIn(provider, next){
    if (!sb) throw new Error('로그인 기능을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    const options = { redirectTo: location.origin + '/login.html?next=' + encodeURIComponent(safeNext(next)) };
    // 카카오: 닉네임·프로필 사진만 요청 (이메일은 받지 않음 → 다른 계정과 이메일로 자동 합쳐지지 않게)
    // Supabase는 카카오에 이메일을 항상 덧붙여 요청해서(KOE205 오류) Supabase 중계 기능 kakao-login을 거쳐 이메일 요청만 뺀다.
    if (provider === 'kakao') {
      const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { ...options, skipBrowserRedirect: true } });
      if (error) throw error;
      location.assign(cfg.url + '/functions/v1/kakao-login' + new URL(data.url).search);
      return;
    }
    if (provider === 'google') options.queryParams = { prompt: 'select_account' };
    const { error } = await sb.auth.signInWithOAuth({ provider, options });
    if (error) throw error;
  }
  // 로그아웃하면 이 기기에 보관한 전자책 리포트 내용도 지움 (형광펜·메모는 남김)
  function clearBooks(){
    try {
      Object.keys(localStorage).filter(k => k.startsWith('fatemap-book:')).forEach(k => localStorage.removeItem(k));
    } catch (_) {}
  }
  async function signOut(){
    try { sessionStorage.removeItem(PENDING); } catch (_) {}
    clearBooks();
    if (sb) await sb.auth.signOut({ scope: 'local' });
  }

  // ── 저장 ──
  const PENDING = 'fm_pending_save';
  function setPending(item){ try { sessionStorage.setItem(PENDING, JSON.stringify({ item, at: Date.now() })); } catch (_) {} }
  function takePending(){
    try {
      const raw = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING);
      const v = raw && JSON.parse(raw);
      return v && Date.now() - v.at < 30 * 60e3 ? v.item : null;   // 30분 안에 돌아온 것만
    } catch (_) { return null; }
  }
  // item = {kind:'card', card_id, card_name}  또는  {kind:'assessment', type, data}
  async function save(item){
    if (item.kind === 'card'){
      const { error } = await sb.from('aroma_card_history').insert({ card_id: item.card_id, card_name: item.card_name });
      if (error) throw error;
    } else {
      const { error } = await sb.from('aroma_assessments').insert({ assessment_type: item.type, result_data: item.data });
      if (error) throw error;
    }
  }

  // 상단 메뉴의 "로그인" ↔ "마이페이지" 바꾸기
  async function syncNav(){
    const s = await getSession();
    document.querySelectorAll('[data-member-link]').forEach(a => {
      a.textContent = s ? '마이페이지' : '로그인';
      a.href = s ? '/mypage.html' : loginUrl();
    });
  }

  const ready = sb ? sb.auth.getSession().then(() => true) : Promise.resolve(false);
  if (sb){
    sb.auth.onAuthStateChange(() => { syncNav(); });
    document.addEventListener('DOMContentLoaded', syncNav);
    if (document.readyState !== 'loading') syncNav();
  }

  window.FM = { ok, sb, ready, safeNext, loginUrl, getSession, getUser, getProfile, hasConsent,
                signIn, signOut, save, setPending, takePending, syncNav };
})();
