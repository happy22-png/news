import { extract } from '@extractus/feed-extractor';
import * as cheerio from 'cheerio';

const SOURCES = {
  // 4개 언론사를 하나의 공통 구조로 정의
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
  jejunews: {
    name: '제주일보',
    site: 'http://www.jejunews.com',
    feed: 'http://www.jejunews.com/rss/allArticle.xml'
  },
  ihalla: {
    name: '한라일보',
    site: 'https://www.ihalla.com',
    feed: 'https://www.ihalla.com/rss/allArticle.xml'
  },
  google_uam: {
    name: '구글 뉴스 검색',
    site: 'https://news.google.com',
    feed: 'https://news.google.com/rss/search?hl=ko&gl=KR&ceid=KR:ko&q='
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

async function fetchFeed(source, keyword = '') {
  let feedUrl = source.feed;
  if (source.name === '구글 뉴스 검색') {
    feedUrl = source.feed + encodeURIComponent(keyword || '제주 UAM');
  }

  const feed = await extract(feedUrl, {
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
  const keyword = req.query.keyword;

  if (!key || !SOURCES[key]) {
    return res.status(400).json({
      error: '존재하지 않는 뉴스 소스입니다.'
    });
  }

  const source = SOURCES[key];

  try {
    const articles = await fetchFeed(source, keyword);
    articles.sort((a, b) => new Date(b.published) - new Date(a.published));

    return res.status(200).json({
      source: key === 'google_uam' ? `구글 검색 (${keyword || '제주 UAM'})` : source.name,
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
