<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patient_documents', function (Blueprint $table) {
            $table->id();
            $table->string('patient_reg_number', 12);
            $table->string('title');
            $table->text('description')->nullable();
            $table->string('file_path');
            $table->string('original_name');
            $table->string('mime_type', 100)->nullable();
            $table->unsignedBigInteger('size_bytes')->nullable();
            $table->string('uploaded_by')->nullable();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->index(['patient_reg_number', 'created_at']);
        });

        Schema::create('patient_intake_forms', function (Blueprint $table) {
            $table->id();
            $table->string('patient_reg_number', 12);
            $table->foreignId('appointment_id')->nullable()->constrained()->nullOnDelete();
            $table->text('medical_conditions')->nullable();
            $table->text('current_medications')->nullable();
            $table->text('allergies')->nullable();
            $table->string('smoking_status', 30)->nullable();
            $table->string('pregnancy_status', 30)->nullable();
            $table->text('additional_notes')->nullable();
            $table->string('signed_name')->nullable();
            $table->timestamp('signed_at')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->unique(['patient_reg_number', 'appointment_id'], 'patient_intake_unique');
        });

        Schema::create('signed_documents', function (Blueprint $table) {
            $table->id();
            $table->string('patient_reg_number', 12);
            $table->foreignId('appointment_id')->nullable()->constrained()->nullOnDelete();
            $table->enum('type', ['consent', 'treatment_plan']);
            $table->string('title');
            $table->text('content');
            $table->enum('status', ['pending', 'signed'])->default('pending');
            $table->string('signed_name')->nullable();
            $table->timestamp('signed_at')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->string('created_by')->nullable();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->index(['patient_reg_number', 'status']);
        });

        Schema::create('installment_plans', function (Blueprint $table) {
            $table->id();
            $table->string('plan_number', 20)->unique();
            $table->string('patient_reg_number', 12);
            $table->string('title');
            $table->decimal('total_amount', 10, 2);
            $table->decimal('down_payment', 10, 2)->default(0.00);
            $table->enum('frequency', ['weekly', 'biweekly', 'monthly']);
            $table->date('start_date');
            $table->enum('status', ['active', 'paid', 'cancelled'])->default('active');
            $table->text('notes')->nullable();
            $table->string('created_by')->nullable();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
        });

        Schema::create('installment_plan_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('installment_plan_id')->constrained()->cascadeOnDelete();
            $table->date('due_date');
            $table->decimal('amount', 10, 2);
            $table->enum('status', ['pending', 'paid', 'overdue'])->default('pending');
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();

            $table->index(['installment_plan_id', 'due_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('installment_plan_items');
        Schema::dropIfExists('installment_plans');
        Schema::dropIfExists('signed_documents');
        Schema::dropIfExists('patient_intake_forms');
        Schema::dropIfExists('patient_documents');
    }
};
