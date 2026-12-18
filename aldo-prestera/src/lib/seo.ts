// Dati strutturati (schema.org) della pizzeria, ricavati da site.ts: nessun dato scritto qui a mano.
import { site } from '../data/site';

const GIORNI: Record<string, string> = {
  Lunedì: 'Monday',
  Martedì: 'Tuesday',
  Mercoledì: 'Wednesday',
  Giovedì: 'Thursday',
  Venerdì: 'Friday',
  Sabato: 'Saturday',
  Domenica: 'Sunday',
};

/** '12:00–17:00, 17:30–00:00' → una fascia per ogni intervallo */
const fasce = (time: string) =>
  time.split(',').map((t) => {
    const [opens, closes] = t.trim().split('–');
    return { opens, closes };
  });

export function restaurantJsonLd(origin: string) {
  const [street, city] = [site.address.street, site.address.city];
  const cap = city.match(/\d{5}/)?.[0];
  const locality = city.replace(/\d{5}\s*/, '').replace(/\s*\(.*\)/, '');
  const province = city.match(/\(([A-Z]{2})\)/)?.[1];

  return {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': `${origin}/#pizzeria`,
    name: site.name,
    url: `${origin}/`,
    telephone: '+39 ' + site.phone,
    email: site.email,
    servesCuisine: 'Pizza',
    address: {
      '@type': 'PostalAddress',
      streetAddress: street,
      postalCode: cap,
      addressLocality: locality,
      addressRegion: province,
      addressCountry: 'IT',
    },
    geo: { '@type': 'GeoCoordinates', latitude: site.map.lat, longitude: site.map.lon },
    openingHoursSpecification: site.hours.week.flatMap((d) =>
      fasce(d.time).map((f) => ({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: `https://schema.org/${GIORNI[d.day]}`,
        opens: f.opens,
        closes: f.closes,
      })),
    ),
    sameAs: site.social.map((s) => s.href),
    hasMenu: `${origin}/ordina`,
    acceptsReservations: `${origin}/prenota`,
    potentialAction: [
      { '@type': 'OrderAction', target: `${origin}/ordina` },
      { '@type': 'ReserveAction', target: `${origin}/prenota` },
    ],
  };
}
