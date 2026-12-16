import type {
  CollectionAfterOperationHook,
  CollectionBeforeOperationHook,
  PayloadRequest,
} from 'payload'

import { type CourseSharing, sameSchoolCourses, sharedInto } from './placementCourses'

// Both hooks only touch what visitors are sent (the website's REST requests).
// The admin and the scripts keep seeing each record under its own course.
const isPublicRequest = (req: PayloadRequest) => !req.user && req.payloadAPI === 'REST'

async function getSharing(req: PayloadRequest): Promise<CourseSharing> {
  const global = await req.payload.findGlobal({ slug: 'placement-sharing', req })
  return (global?.shares as CourseSharing | undefined) ?? {}
}

// A request for one course (/placement-highlights/mca) also fetches the
// courses shared into it.
export const includeSharedCourses: CollectionBeforeOperationHook = async ({
  args,
  operation,
  req,
}) => {
  const where = (args as { where?: Record<string, any> }).where
  const course = where?.course?.equals
  if (operation !== 'read' || typeof course !== 'string' || !isPublicRequest(req)) return args

  const sources = sharedInto(await getSharing(req), course)
  if (!sources.length) return args
  return { ...args, where: { ...where, course: { in: [course, ...sources] } } }
}

// A request for all placements (/placement-highlights) gets an extra copy of
// each shared record, labelled with the course it is also shown under.
export const addSharedCopies: CollectionAfterOperationHook = async ({
  args,
  operation,
  req,
  result,
}) => {
  const where = (args as { where?: Record<string, any> }).where
  if (operation !== 'find' || where?.course || !isPublicRequest(req)) return result

  const sharing = await getSharing(req)
  const page = result as { docs: { course: string }[] }
  const copies = page.docs.flatMap((doc) =>
    sameSchoolCourses(doc.course)
      .filter((target) => sharing[doc.course]?.includes(target))
      .map((target) => ({ ...doc, course: target })),
  )
  return { ...page, docs: [...page.docs, ...copies] } as typeof result
}
