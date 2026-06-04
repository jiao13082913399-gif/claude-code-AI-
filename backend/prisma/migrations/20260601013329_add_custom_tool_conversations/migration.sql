-- CreateTable
CREATE TABLE "custom_tool_conversations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "title" TEXT,
    "messages_json" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'active',
    "requirement_id" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "custom_tool_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "custom_tool_conversations_user_id_idx" ON "custom_tool_conversations"("user_id");

-- CreateIndex
CREATE INDEX "custom_tool_conversations_status_idx" ON "custom_tool_conversations"("status");

-- CreateIndex
CREATE INDEX "custom_tool_conversations_created_at_idx" ON "custom_tool_conversations"("created_at");
