/**
 * Website feature switches.
 *
 * Dues and settlements (회비/정산) are hidden on the website until the club is
 * ready to use them. The code and the mobile API stay in place; set
 * NEXT_PUBLIC_WEB_FINANCE_ENABLED=true at build time to show them again.
 */
export const WEB_FINANCE_ENABLED = process.env.NEXT_PUBLIC_WEB_FINANCE_ENABLED === "true";
