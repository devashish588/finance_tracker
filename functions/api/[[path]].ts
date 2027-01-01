import { api } from "../../server/api"
import type { Env } from "../../server/types"

export const onRequest = ({ request, env, waitUntil }: { request: Request; env: Env; waitUntil: (work: Promise<unknown>) => void }) => api(request, env, waitUntil)
