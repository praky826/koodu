/** The old quest page's address now leads to today's quest. */
import { Navigate, useParams } from 'react-router-dom'
import type { RouteDef } from '../../features'

const ToQuest = () => <Navigate to={`/quest/${useParams().id}`} replace />

export const routes: RouteDef[] = [{ path: '/g/:id/quest', Component: ToQuest }]
