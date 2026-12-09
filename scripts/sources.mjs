export const SOURCE_CHAINS = Object.freeze({
  market: [
    { name: 'Opinet', role: 'main', url: 'https://www.opinet.co.kr/glopopdSelect.do' },
    { name: 'Yahoo Finance futures', role: 'fallback', url: 'https://finance.yahoo.com/markets/commodities/' },
    { name: 'Cached market series', role: 'cache', url: null },
  ],
  fx: [
    { name: 'Frankfurter', role: 'main', url: 'https://frankfurter.dev/' },
    { name: 'BSP', role: 'fallback', url: 'https://www.bsp.gov.ph/SitePages/Statistics/ExchangeRate.aspx' },
    { name: 'Yahoo PHP/X', role: 'fallback', url: 'https://finance.yahoo.com/quote/PHP=X/' },
    { name: 'ExchangeRate-API', role: 'fallback', url: 'https://www.exchangerate-api.com/docs/free' },
    { name: 'Cached USD/PHP', role: 'cache', url: null },
  ],
  news: [
    { name: 'Google News', role: 'main', url: 'https://news.google.com/search?q=Philippines%20fuel%20price%20adjustment' },
    { name: 'GMA Network', role: 'fallback', url: 'https://data.gmanetwork.com/gno/rss/money/feed.xml' },
    { name: 'Inquirer', role: 'fallback', url: 'https://business.inquirer.net/feed' },
    { name: 'Philstar', role: 'fallback', url: 'https://www.philstar.com/rss/headlines' },
    { name: 'Rappler', role: 'fallback', url: 'https://www.rappler.com/business/feed/' },
  ],
  actual: [
    { name: 'DOE Oil Monitor', role: 'main', url: 'https://doe.gov.ph/data-and-prices/liquid-fuels/oil-monitor' },
    { name: 'DOE Prior Notice', role: 'fallback', url: 'https://doe.gov.ph/data-and-prices/liquid-fuels/retail-pump-prices/price-adjustments' },
    { name: 'GMA Network', role: 'fallback', url: 'https://data.gmanetwork.com/gno/rss/money/feed.xml' },
    { name: 'Inquirer', role: 'fallback', url: 'https://business.inquirer.net/feed' },
    { name: 'Philstar or Rappler', role: 'fallback', url: null },
  ],
  benchmark: [
    { name: 'DOE Oil Monitor', role: 'main', url: 'https://doe.gov.ph/data-and-prices/liquid-fuels/oil-monitor' },
    { name: 'Opinet', role: 'fallback', url: 'https://www.opinet.co.kr/glopopdSelect.do' },
    { name: 'Yahoo Finance', role: 'fallback', url: 'https://finance.yahoo.com/markets/commodities/' },
    { name: 'BSP exchange rate', role: 'fallback', url: 'https://www.bsp.gov.ph/SitePages/Statistics/ExchangeRate.aspx' },
    { name: 'Cached benchmark', role: 'cache', url: null },
  ],
});
