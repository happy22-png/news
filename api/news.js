import { extract } from '@extractus/feed-extractor';
import * as cheerio from 'cheerio';

const SOURCES = {
  headlinejeju: {
    name: '헤드라인제주',
    site: 'https://www.headlinejeju.co.kr',
    feed: 'https://www.headlinejeju.co.kr/rss/allArticle.xml'
  },
  jejusori: {
    name: '제주의소리',
    site: 'https://www.jejusori.net',
    feed: 'https://www.jejusori.net/rss/allArticle.xml'
  },
  // 다음뉴스 대신 구글 검색(제주 UAM) 피드 추가
  google_uam: {
    name: '구글 검색 (제주 UAM)',
    site: 'https://news.google.com',
    // '제주 UAM'을 검색어로 지정하고 최신순(ceid=KR:ko)으로 설정한 구글 뉴스 RSS
    feed: 'https://news.google.com/rss/search?q=' + encodeURIComponent('제주 UAM') + '&hl=ko&gl=KR&ceid=KR:ko'
  }
};

function stripHtml(value = '') {
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchFeed(source) {
  const feed = await extract(source.feed, {
    getExtraEntryFields: (feedEntry) => {
      const $ = cheerio.load(feedEntry.description || '');
      return {
        subtitle: stripHtml($('p').first().text() || feedEntry.description || '')
      };
    }
  });

  return (feed.entries || []).slice(0, 15).map((item) => ({
    title: stripHtml(item.title),
    subtitle: stripHtml(item.subtitle || item.description || item.content || '').slice(0, 180),
    url: item.link,
    // 날짜 데이터 추출 안정성 강화
    published: item.published || item.publishedTime || item.updated || new Date().toISOString()
  }));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=600');

  if (req.method === 'OPTIONS') return res.status(204).end();

  const key = req.query.source;
  // 허용 키값 목록 수정
  if (!key || !SOURCES[key]) {
    return res.status(400).json({
      error: 'source must be one of: headlinejeju, jejusori, google_uam'
    });
  }

  const source = SOURCES[key];

  try {
    const articles = await fetchFeed(source);
    
    // 구글 검색 결과 등 모든 소스가 확실하게 날짜 내림차순(최신순)으로 정렬되도록 보정
    articles.sort((a, b) => new Date(b.published) - new Date(a.published));

    return res.status(200).json({
      source: source.name,
      site: source.site,
      updatedAt: new Date().toISOString(),
      articles
    });
  } catch (error) {
    return res.status(502).json({
      source: source.name,
      site: source.site,
      error: '뉴스를 가져오지 못했습니다.',
      detail: error?.message || String(error)
    });
  }
}
