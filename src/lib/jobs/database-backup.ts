import { prisma } from "@/lib/db";
import { put, list, del } from "@vercel/blob";

export interface BackupResult {
  filename: string;
  url?: string;
  sizeBytes?: number;
  totalRecords: number;
  tableCounts: Record<string, number>;
  prunedCount: number;
  durationMs: number;
}

const RETENTION_DAYS = parseInt(process.env.BACKUP_RETENTION_DAYS || "30", 10);

/**
 * Creates a full JSON snapshot of household/lifehub database tables and uploads it to Vercel Blob.
 * Automatically prunes backups older than RETENTION_DAYS (default 30 days).
 */
export async function executeDatabaseBackup(): Promise<BackupResult> {
  const startTime = Date.now();
  console.log(`[Backup Job] Starting automated backup at ${new Date().toISOString()}...`);

  const [
    users,
    accounts,
    sessions,
    groups,
    groupMembers,
    groupInvitations,
    taskLists,
    tasks,
    taskAssignments,
    taskComments,
    groceryLists,
    groceryItems,
    pantryCategories,
    pantryItems,
    categories,
    budgets,
    recurringRules,
    transactions,
    debts,
    debtPayments,
    bills,
    shares,
    notifications,
    auditLogs,
  ] = await Promise.all([
    prisma.user.findMany(),
    prisma.account.findMany(),
    prisma.session.findMany(),
    prisma.group.findMany(),
    prisma.groupMember.findMany(),
    prisma.groupInvitation.findMany(),
    prisma.taskList.findMany(),
    prisma.task.findMany(),
    prisma.taskAssignment.findMany(),
    prisma.taskComment.findMany(),
    prisma.groceryList.findMany(),
    prisma.groceryItem.findMany(),
    prisma.pantryCategory.findMany(),
    prisma.pantryItem.findMany(),
    prisma.category.findMany(),
    prisma.budget.findMany(),
    prisma.recurringRule.findMany(),
    prisma.transaction.findMany(),
    prisma.debt.findMany(),
    prisma.debtPayment.findMany(),
    prisma.bill.findMany(),
    prisma.share.findMany(),
    prisma.notification.findMany(),
    prisma.auditLog.findMany(),
  ]);

  const tableCounts: Record<string, number> = {
    User: users.length,
    Account: accounts.length,
    Session: sessions.length,
    Group: groups.length,
    GroupMember: groupMembers.length,
    GroupInvitation: groupInvitations.length,
    TaskList: taskLists.length,
    Task: tasks.length,
    TaskAssignment: taskAssignments.length,
    TaskComment: taskComments.length,
    GroceryList: groceryLists.length,
    GroceryItem: groceryItems.length,
    PantryCategory: pantryCategories.length,
    PantryItem: pantryItems.length,
    Category: categories.length,
    Budget: budgets.length,
    RecurringRule: recurringRules.length,
    Transaction: transactions.length,
    Debt: debts.length,
    DebtPayment: debtPayments.length,
    Bill: bills.length,
    Share: shares.length,
    Notification: notifications.length,
    AuditLog: auditLogs.length,
  };

  const totalRecords = Object.values(tableCounts).reduce((a, b) => a + b, 0);

  const payload = {
    metadata: {
      version: 1,
      appName: "lifehub",
      createdAt: new Date().toISOString(),
      totalRecords,
      tableCounts,
    },
    data: {
      users,
      accounts,
      sessions,
      groups,
      groupMembers,
      groupInvitations,
      taskLists,
      tasks,
      taskAssignments,
      taskComments,
      groceryLists,
      groceryItems,
      pantryCategories,
      pantryItems,
      categories,
      budgets,
      recurringRules,
      transactions,
      debts,
      debtPayments,
      bills,
      shares,
      notifications,
      auditLogs,
    },
  };

  const jsonContent = JSON.stringify(payload, null, 2);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const filename = `household_backup_${timestamp}.json`;

  let uploadedUrl = "";
  const sizeBytes = Buffer.byteLength(jsonContent, "utf8");

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const blob = await put(`backups/${filename}`, jsonContent, {
        access: "public",
        addRandomSuffix: false,
        contentType: "application/json",
      });
      uploadedUrl = blob.url;
      console.log(`[Backup Job] Uploaded to Vercel Blob: ${blob.url} (${(sizeBytes / 1024).toFixed(1)} KB)`);
    } catch (err) {
      console.error("[Backup Job] Failed to upload to Vercel Blob:", err);
      throw err;
    }
  } else {
    console.warn("[Backup Job] BLOB_READ_WRITE_TOKEN not found in environment; generated snapshot in memory.");
  }

  let prunedCount = 0;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const { blobs } = await list({ prefix: "backups/" });
      const maxAgeMs = RETENTION_DAYS * 24 * 60 * 60 * 1000;
      const now = Date.now();

      for (const b of blobs) {
        const fileAge = now - new Date(b.uploadedAt).getTime();
        if (fileAge > maxAgeMs) {
          await del(b.url);
          console.log(`[Backup Job] Pruned expired backup: ${b.pathname}`);
          prunedCount++;
        }
      }
    } catch (pruneErr) {
      console.warn("[Backup Job] Warning during expired backup pruning:", pruneErr);
    }
  }

  const durationMs = Date.now() - startTime;
  console.log(`[Backup Job] Completed in ${durationMs}ms. Total records: ${totalRecords}`);

  return {
    filename,
    url: uploadedUrl,
    sizeBytes,
    totalRecords,
    tableCounts,
    prunedCount,
    durationMs,
  };
}
