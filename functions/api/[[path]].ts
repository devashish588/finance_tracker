import { api } from "../../server/api"
import type { Env } from "../../server/types"

export const onRequest = ({ request, env }: { request: Request; env: Env }) => api(request, env)
