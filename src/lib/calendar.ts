// Country names as they appear in Myfxbook's links: two letter code and currency.
const COUNTRIES: Record<string, [string, string]> = Object.fromEntries(`
united-states US USD, euro-area EU EUR, european-union EU EUR, germany DE EUR, france FR EUR, italy IT EUR, spain ES EUR,
netherlands NL EUR, belgium BE EUR, austria AT EUR, portugal PT EUR, ireland IE EUR, greece GR EUR, finland FI EUR,
slovakia SK EUR, slovenia SI EUR, lithuania LT EUR, latvia LV EUR, estonia EE EUR, cyprus CY EUR, malta MT EUR,
luxembourg LU EUR, croatia HR EUR, united-kingdom GB GBP, japan JP JPY, switzerland CH CHF, canada CA CAD,
australia AU AUD, new-zealand NZ NZD, china CN CNY, hong-kong HK HKD, singapore SG SGD, india IN INR,
south-korea KR KRW, taiwan TW TWD, indonesia ID IDR, malaysia MY MYR, philippines PH PHP, thailand TH THB,
vietnam VN VND, pakistan PK PKR, russia RU RUB, turkey TR TRY, poland PL PLN, czech-republic CZ CZK,
hungary HU HUF, romania RO RON, bulgaria BG BGN, sweden SE SEK, norway NO NOK, denmark DK DKK, iceland IS ISK,
south-africa ZA ZAR, brazil BR BRL, mexico MX MXN, argentina AR ARS, chile CL CLP, colombia CO COP, peru PE PEN,
israel IL ILS, saudi-arabia SA SAR, united-arab-emirates AE AED, qatar QA QAR, egypt EG EGP, nigeria NG NGN,
kenya KE KES, ethiopia ET ETB
`.split(',').map((entry) => {
  const [slug, code, currency] = entry.trim().split(' ');
  return [slug, [code, currency]];
}));

export function countryInfo(slug: string) {
  const [code, currency] = COUNTRIES[slug] ?? ['', ''];
  // A flag is the two letters of the country written as "regional indicator" symbols.
  const flag = code ? String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0))) : '🌐';
  return { flag, currency, name: slug.replaceAll('-', ' ') };
}

/** Whether a released figure came in above or below what was expected. */
export function surprise(actual: string, consensus: string): 'above' | 'below' | '' {
  const [a, c] = [actual, consensus].map((text) => Number.parseFloat(text.replaceAll(',', '')));
  if (Number.isNaN(a) || Number.isNaN(c) || a === c) return '';
  return a > c ? 'above' : 'below';
}
