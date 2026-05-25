import { and, eq, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { notes, resources, workspaces, type Database } from "@kubertube/db";

/**
 * Shared ownership checks for tRPC procedures.
 *
 * Every check is implemented as a JOIN through `workspaces.user_id`
 * so the request cannot bypass the workspace owner via a spoofed
 * resourceId / noteId. All helpers throw NOT_FOUND on miss — never
 * FORBIDDEN — so the surface doesn't enumerate existing IDs.
 */

export async function assertOwnsWorkspace(
  db: Database,
  userId: string,
  workspaceId: string,
): Promise<void> {
  const [row] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(
      and(
        eq(workspaces.id, workspaceId),
        eq(workspaces.userId, userId),
        isNull(workspaces.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw new TRPCError({ code: "NOT_FOUND" });
}

export async function assertOwnsResource(
  db: Database,
  userId: string,
  resourceId: string,
): Promise<void> {
  const [row] = await db
    .select({ id: resources.id })
    .from(resources)
    .innerJoin(workspaces, eq(workspaces.id, resources.workspaceId))
    .where(
      and(
        eq(resources.id, resourceId),
        eq(workspaces.userId, userId),
        isNull(resources.deletedAt),
        isNull(workspaces.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw new TRPCError({ code: "NOT_FOUND" });
}

export async function assertOwnsNote(
  db: Database,
  userId: string,
  noteId: string,
): Promise<void> {
  const [row] = await db
    .select({ id: notes.id })
    .from(notes)
    .innerJoin(resources, eq(resources.id, notes.resourceId))
    .innerJoin(workspaces, eq(workspaces.id, resources.workspaceId))
    .where(
      and(
        eq(notes.id, noteId),
        eq(workspaces.userId, userId),
        isNull(notes.deletedAt),
        isNull(resources.deletedAt),
        isNull(workspaces.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw new TRPCError({ code: "NOT_FOUND" });
}
