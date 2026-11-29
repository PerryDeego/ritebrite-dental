<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assistant_knowledge', function (Blueprint $table) {
            $table->id();
            $table->string('question')->unique();
            $table->text('answer');
            $table->json('keywords')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('conversations', function (Blueprint $table) {
            $table->id();
            $table->enum('source', ['website', 'messenger', 'staff'])->default('website');
            $table->string('visitor_name')->nullable();
            $table->string('visitor_email')->nullable();
            $table->string('visitor_phone')->nullable();
            $table->string('patient_reg_number', 12)->nullable();
            $table->string('assigned_to')->nullable();
            $table->enum('status', ['open', 'pending', 'closed'])->default('open');
            $table->json('metadata')->nullable();
            $table->timestamp('last_message_at')->nullable()->index();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->nullOnDelete();
        });

        Schema::create('conversation_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained()->cascadeOnDelete();
            $table->enum('sender_type', ['visitor', 'assistant', 'staff', 'messenger']);
            $table->string('sender_id')->nullable();
            $table->text('body');
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['conversation_id', 'created_at']);
        });

        Schema::create('leads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name');
            $table->string('email')->nullable();
            $table->string('phone')->nullable();
            $table->string('intent')->nullable();
            $table->text('notes')->nullable();
            $table->enum('status', ['new', 'contacted', 'converted', 'closed'])->default('new');
            $table->string('patient_reg_number', 12)->nullable();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->nullOnDelete();
        });

        Schema::create('assistant_queries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->nullable()->constrained()->nullOnDelete();
            $table->enum('requester_type', ['visitor', 'staff']);
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->text('question');
            $table->text('answer');
            $table->json('sources')->nullable();
            $table->timestamps();
        });

        Schema::create('scribe_drafts', function (Blueprint $table) {
            $table->id();
            $table->string('patient_reg_number', 12)->nullable();
            $table->string('staff_emp_number', 12)->nullable();
            $table->foreignId('appointment_id')->nullable()->constrained()->nullOnDelete();
            $table->text('raw_text');
            $table->text('subjective')->nullable();
            $table->text('objective')->nullable();
            $table->text('assessment')->nullable();
            $table->text('plan')->nullable();
            $table->enum('status', ['draft', 'reviewed'])->default('draft');
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->nullOnDelete();
            $table->foreign('staff_emp_number')->references('emp_number')->on('staff_members')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('scribe_drafts');
        Schema::dropIfExists('assistant_queries');
        Schema::dropIfExists('leads');
        Schema::dropIfExists('conversation_messages');
        Schema::dropIfExists('conversations');
        Schema::dropIfExists('assistant_knowledge');
    }
};
