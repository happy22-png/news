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
  daum: {
    name: '다음뉴스',
    site: 'https://news.daum.net',
    feed: 'https://news.daum.net/rss/today/primary/all'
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
    published: item.published || item.publishedTime || item.updated || ''
  }));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=600');

  if (req.method === 'OPTIONS') return res.status(204).end();

  const key = req.query.source;
  if (!key || !SOURCES[key]) {
    return res.status(400).json({
      error: 'source must be one of: headlinejeju, jejusori, daum'
    });
  }

  const source = SOURCES[key];

  try {
    const articles = await fetchFeed(source);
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
