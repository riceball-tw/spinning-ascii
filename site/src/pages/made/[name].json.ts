import type { APIRoute } from 'astro'
import { madeText, slug } from '../../data'
export const getStaticPaths = () => Object.keys(madeText).map(name => ({ params: { name: slug(name) }, props: { name } }))
export const GET: APIRoute = ({ props }) => new Response(madeText[props.name])
