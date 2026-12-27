import type { APIRoute } from 'astro'
import { madeText } from '../../data'
export const getStaticPaths = () => Object.keys(madeText).map(name => ({ params: { name } }))
export const GET: APIRoute = ({ params }) => new Response(madeText[params.name!])
