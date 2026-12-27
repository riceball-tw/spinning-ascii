/** A page of this site, under whatever folder it is served from: url('/docs/'). Other links are left as they are. */
export const url = (to: string) => to[0] === '/' ? import.meta.env.BASE_URL.replace(/\/$/, '') + to : to
