/** Where six-digit codes are looked up. Empty when the site is built without them. */
export const INTRODUCER = process.env.NEXT_PUBLIC_INTRODUCER ?? "";
/** Tells a device its own public address, so devices on different networks can meet. Only used with codes. */
export const STUN_HOST = "stun.cloudflare.com";
export const STUN = `stun:${STUN_HOST}:3478`;
