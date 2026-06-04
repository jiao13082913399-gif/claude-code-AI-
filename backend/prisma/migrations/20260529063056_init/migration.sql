-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "phone" TEXT,
    "nickname" TEXT,
    "avatar" TEXT,
    "role" TEXT NOT NULL DEFAULT 'doctor',
    "position" TEXT,
    "city" TEXT,
    "current_store_id" TEXT,
    "is_director" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "last_login_at" DATETIME,
    CONSTRAINT "users_current_store_id_fkey" FOREIGN KEY ("current_store_id") REFERENCES "stores" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "user_auth_bindings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "open_id" TEXT,
    "union_id" TEXT,
    "credential" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "user_auth_bindings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stores" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "city" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "user_store_relations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "store_id" TEXT NOT NULL,
    "role" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "user_store_relations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_store_relations_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "memories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT,
    "store_id" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'user',
    "key" TEXT,
    "title" TEXT,
    "content" TEXT NOT NULL,
    "source" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "memories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "memory_update_suggestions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "memory_id" TEXT,
    "user_id" TEXT NOT NULL,
    "recording_id" TEXT,
    "suggested_content" TEXT NOT NULL,
    "reason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "memory_update_suggestions_memory_id_fkey" FOREIGN KEY ("memory_id") REFERENCES "memories" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "memory_update_suggestions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "memory_update_suggestions_recording_id_fkey" FOREIGN KEY ("recording_id") REFERENCES "recordings" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "recordings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "store_id" TEXT,
    "audio_url" TEXT NOT NULL,
    "audio_format" TEXT,
    "audio_duration" INTEGER,
    "upload_type" TEXT NOT NULL DEFAULT 'record',
    "transcript_text" TEXT,
    "ai_detected_scene" TEXT,
    "processing_status" TEXT NOT NULL DEFAULT 'uploading',
    "pet_owner_name" TEXT,
    "pet_name" TEXT,
    "error_message" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "recordings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "recordings_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "generation_results" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "recording_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "result_type" TEXT NOT NULL,
    "title" TEXT,
    "content_json" TEXT,
    "content_text" TEXT,
    "module_status" TEXT NOT NULL DEFAULT 'pending',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "is_default_generated" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "confirmed_by_user" BOOLEAN NOT NULL DEFAULT false,
    "confirmed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "generation_results_recording_id_fkey" FOREIGN KEY ("recording_id") REFERENCES "recordings" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "generation_results_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "generation_feedback" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "generation_result_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "custom_reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "generation_feedback_generation_result_id_fkey" FOREIGN KEY ("generation_result_id") REFERENCES "generation_results" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "generation_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "todos" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "recording_id" TEXT,
    "generation_result_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "pet_owner_name" TEXT,
    "pet_name" TEXT,
    "due_time" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "todos_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "todos_recording_id_fkey" FOREIGN KEY ("recording_id") REFERENCES "recordings" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "todos_generation_result_id_fkey" FOREIGN KEY ("generation_result_id") REFERENCES "generation_results" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "custom_tool_requirements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "store_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "requirement_json" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "custom_tool_requirements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "projects" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "store_id" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "projects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "project_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "project_id" TEXT NOT NULL,
    "item_type" TEXT NOT NULL,
    "recording_id" TEXT,
    "generation_result_id" TEXT,
    "resource_id" TEXT,
    "title" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "project_items_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "project_items_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "resources" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT,
    "store_id" TEXT,
    "type" TEXT NOT NULL DEFAULT 'note',
    "title" TEXT NOT NULL,
    "url" TEXT,
    "content" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "resources_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT,
    "before_data" TEXT,
    "after_data" TEXT,
    "ip" TEXT,
    "user_agent" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ai_call_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT,
    "recording_id" TEXT,
    "generation_result_id" TEXT,
    "call_type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model_name" TEXT NOT NULL,
    "prompt_version" TEXT,
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "latency_ms" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'success',
    "error_message" TEXT,
    "estimated_cost" REAL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ai_call_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ai_call_logs_recording_id_fkey" FOREIGN KEY ("recording_id") REFERENCES "recordings" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ai_call_logs_generation_result_id_fkey" FOREIGN KEY ("generation_result_id") REFERENCES "generation_results" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE INDEX "users_current_store_id_idx" ON "users"("current_store_id");

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE INDEX "users_created_at_idx" ON "users"("created_at");

-- CreateIndex
CREATE INDEX "user_auth_bindings_user_id_idx" ON "user_auth_bindings"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_auth_bindings_provider_open_id_key" ON "user_auth_bindings"("provider", "open_id");

-- CreateIndex
CREATE UNIQUE INDEX "stores_code_key" ON "stores"("code");

-- CreateIndex
CREATE INDEX "stores_status_idx" ON "stores"("status");

-- CreateIndex
CREATE INDEX "stores_created_at_idx" ON "stores"("created_at");

-- CreateIndex
CREATE INDEX "user_store_relations_user_id_idx" ON "user_store_relations"("user_id");

-- CreateIndex
CREATE INDEX "user_store_relations_store_id_idx" ON "user_store_relations"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_store_relations_user_id_store_id_key" ON "user_store_relations"("user_id", "store_id");

-- CreateIndex
CREATE INDEX "memories_user_id_idx" ON "memories"("user_id");

-- CreateIndex
CREATE INDEX "memories_store_id_idx" ON "memories"("store_id");

-- CreateIndex
CREATE INDEX "memories_created_at_idx" ON "memories"("created_at");

-- CreateIndex
CREATE INDEX "memory_update_suggestions_user_id_idx" ON "memory_update_suggestions"("user_id");

-- CreateIndex
CREATE INDEX "memory_update_suggestions_recording_id_idx" ON "memory_update_suggestions"("recording_id");

-- CreateIndex
CREATE INDEX "memory_update_suggestions_memory_id_idx" ON "memory_update_suggestions"("memory_id");

-- CreateIndex
CREATE INDEX "memory_update_suggestions_status_idx" ON "memory_update_suggestions"("status");

-- CreateIndex
CREATE INDEX "memory_update_suggestions_created_at_idx" ON "memory_update_suggestions"("created_at");

-- CreateIndex
CREATE INDEX "recordings_user_id_idx" ON "recordings"("user_id");

-- CreateIndex
CREATE INDEX "recordings_store_id_idx" ON "recordings"("store_id");

-- CreateIndex
CREATE INDEX "recordings_processing_status_idx" ON "recordings"("processing_status");

-- CreateIndex
CREATE INDEX "recordings_created_at_idx" ON "recordings"("created_at");

-- CreateIndex
CREATE INDEX "generation_results_recording_id_idx" ON "generation_results"("recording_id");

-- CreateIndex
CREATE INDEX "generation_results_user_id_idx" ON "generation_results"("user_id");

-- CreateIndex
CREATE INDEX "generation_results_result_type_idx" ON "generation_results"("result_type");

-- CreateIndex
CREATE INDEX "generation_results_status_idx" ON "generation_results"("status");

-- CreateIndex
CREATE INDEX "generation_results_created_at_idx" ON "generation_results"("created_at");

-- CreateIndex
CREATE INDEX "generation_feedback_generation_result_id_idx" ON "generation_feedback"("generation_result_id");

-- CreateIndex
CREATE INDEX "generation_feedback_user_id_idx" ON "generation_feedback"("user_id");

-- CreateIndex
CREATE INDEX "generation_feedback_action_idx" ON "generation_feedback"("action");

-- CreateIndex
CREATE INDEX "generation_feedback_created_at_idx" ON "generation_feedback"("created_at");

-- CreateIndex
CREATE INDEX "todos_user_id_idx" ON "todos"("user_id");

-- CreateIndex
CREATE INDEX "todos_recording_id_idx" ON "todos"("recording_id");

-- CreateIndex
CREATE INDEX "todos_generation_result_id_idx" ON "todos"("generation_result_id");

-- CreateIndex
CREATE INDEX "todos_status_idx" ON "todos"("status");

-- CreateIndex
CREATE INDEX "todos_created_at_idx" ON "todos"("created_at");

-- CreateIndex
CREATE INDEX "custom_tool_requirements_user_id_idx" ON "custom_tool_requirements"("user_id");

-- CreateIndex
CREATE INDEX "custom_tool_requirements_store_id_idx" ON "custom_tool_requirements"("store_id");

-- CreateIndex
CREATE INDEX "custom_tool_requirements_status_idx" ON "custom_tool_requirements"("status");

-- CreateIndex
CREATE INDEX "custom_tool_requirements_created_at_idx" ON "custom_tool_requirements"("created_at");

-- CreateIndex
CREATE INDEX "projects_user_id_idx" ON "projects"("user_id");

-- CreateIndex
CREATE INDEX "projects_store_id_idx" ON "projects"("store_id");

-- CreateIndex
CREATE INDEX "projects_status_idx" ON "projects"("status");

-- CreateIndex
CREATE INDEX "projects_created_at_idx" ON "projects"("created_at");

-- CreateIndex
CREATE INDEX "project_items_project_id_idx" ON "project_items"("project_id");

-- CreateIndex
CREATE INDEX "project_items_recording_id_idx" ON "project_items"("recording_id");

-- CreateIndex
CREATE INDEX "project_items_generation_result_id_idx" ON "project_items"("generation_result_id");

-- CreateIndex
CREATE INDEX "project_items_resource_id_idx" ON "project_items"("resource_id");

-- CreateIndex
CREATE INDEX "project_items_created_at_idx" ON "project_items"("created_at");

-- CreateIndex
CREATE INDEX "resources_user_id_idx" ON "resources"("user_id");

-- CreateIndex
CREATE INDEX "resources_store_id_idx" ON "resources"("store_id");

-- CreateIndex
CREATE INDEX "resources_type_idx" ON "resources"("type");

-- CreateIndex
CREATE INDEX "resources_created_at_idx" ON "resources"("created_at");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "audit_logs_target_type_idx" ON "audit_logs"("target_type");

-- CreateIndex
CREATE INDEX "audit_logs_target_id_idx" ON "audit_logs"("target_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "ai_call_logs_user_id_idx" ON "ai_call_logs"("user_id");

-- CreateIndex
CREATE INDEX "ai_call_logs_recording_id_idx" ON "ai_call_logs"("recording_id");

-- CreateIndex
CREATE INDEX "ai_call_logs_generation_result_id_idx" ON "ai_call_logs"("generation_result_id");

-- CreateIndex
CREATE INDEX "ai_call_logs_call_type_idx" ON "ai_call_logs"("call_type");

-- CreateIndex
CREATE INDEX "ai_call_logs_status_idx" ON "ai_call_logs"("status");

-- CreateIndex
CREATE INDEX "ai_call_logs_created_at_idx" ON "ai_call_logs"("created_at");
