// YouTube Data API v3로 최상위 댓글 작성자를 가져옵니다. (답글은 제외)
const ERR = {
  commentsDisabled: '이 영상은 댓글이 꺼져 있습니다.', videoNotFound: '영상을 찾을 수 없습니다.',
  quotaExceeded: '오늘의 API 사용량을 모두 썼습니다.', keyInvalid: 'API 키가 올바르지 않습니다.',
};
export function videoId(url) {
  const s = url.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  return s.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})(?![\w-])/)?.[1] ?? null;
}
export async function loadComments({ url, key, word = '', once = true, progress = () => {}, maxPages = 100, get = fetch }) {
  const id = videoId(url);
  if (!id) throw Error('유튜브 영상 주소를 확인해 주세요.');
  if (!key) throw Error('API 키를 넣어 주세요.');
  const names = [], seen = new Set();
  let token = '', read = 0;
  for (let page = 0; page < maxPages; page++) {
    const q = new URLSearchParams({ part: 'snippet', videoId: id, maxResults: 100, textFormat: 'plainText', key });
    if (token) q.set('pageToken', token);
    let res;
    try { res = await get('https://www.googleapis.com/youtube/v3/commentThreads?' + q); }
    catch { throw Error('유튜브에 연결하지 못했습니다. 인터넷 연결이나 접속 차단을 확인해 주세요.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const why = data.error?.errors?.[0]?.reason;
      throw Error(ERR[why] || (/API key/i.test(data.error?.message) ? ERR.keyInvalid : `댓글을 가져오지 못했습니다. (${why || res.status})`));
    }
    for (const item of data.items || []) {
      const c = item.snippet.topLevelComment.snippet, who = c.authorChannelId?.value || c.authorDisplayName;
      read++;
      if (word && !c.textDisplay.toLowerCase().includes(word.toLowerCase())) continue;
      if (once && seen.has(who)) continue;
      seen.add(who); names.push(c.authorDisplayName.replace(/[,*\n]/g, ' ').trim() || '이름 없음');
    }
    progress(read);
    token = data.nextPageToken;
    if (!token) return names;
  }
  throw Error(`댓글이 너무 많아(${read}개 이상) 전부 읽지 못했습니다. 일부만으로 추첨하지 않도록 멈췄습니다.`);
}
