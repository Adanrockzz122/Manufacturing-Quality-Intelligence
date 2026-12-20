/** The product can live in a folder of a site, such as /Manufacturing-Quality-Intelligence/. */
const BASE = import.meta.env.BASE_URL;

/** An address inside the product, as the browser needs it. Giving it one twice does no harm. */
export const inside = (address: string, base = BASE) =>
  base === "/" || !address.startsWith("/") || address.startsWith(base)
    ? address
    : base + address.slice(1);
