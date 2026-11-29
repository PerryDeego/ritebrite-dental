<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add the workflow records used by the comprehensive staff and patient platform.
     */
    public function up(): void
    {
        Schema::table('appointments', function (Blueprint $table): void {
            $table->timestamp('checked_in_at')->nullable()->after('confirmed_at');
        });

        Schema::table('conversations', function (Blueprint $table): void {
            $table->enum('priority', ['low', 'normal', 'high', 'urgent'])
                ->default('normal')
                ->after('status');
            $table->json('tags')->nullable()->after('priority');
            $table->timestamp('sla_due_at')->nullable()->after('tags');
        });

        Schema::create('appointment_waitlist', function (Blueprint $table): void {
            $table->id();
            $table->string('patient_reg_number', 12);
            $table->string('service_code', 20);
            $table->string('preferred_staff_emp_number', 20)->nullable();
            $table->dateTime('requested_for');
            $table->enum('status', ['pending', 'offered', 'fulfilled', 'cancelled'])->default('pending');
            $table->enum('priority', ['low', 'normal', 'high'])->default('normal');
            $table->text('notes')->nullable();
            $table->string('created_by')->nullable();
            $table->foreignId('fulfilled_appointment_id')->nullable()->constrained('appointments')->nullOnDelete();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->foreign('service_code')->references('service_code')->on('dental_services')->cascadeOnDelete();
            $table->foreign('preferred_staff_emp_number')->references('emp_number')->on('staff_members')->nullOnDelete();
            $table->index(['status', 'requested_for']);
            $table->index(['patient_reg_number', 'status']);
        });

        Schema::create('treatment_plans', function (Blueprint $table): void {
            $table->id();
            $table->string('plan_number', 20)->unique();
            $table->string('patient_reg_number', 12);
            $table->string('title');
            $table->text('description')->nullable();
            $table->enum('status', ['draft', 'sent', 'approved', 'declined'])->default('draft');
            $table->decimal('total_amount', 10, 2)->default(0.00);
            $table->string('created_by')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('decided_at')->nullable();
            $table->text('decision_notes')->nullable();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->index(['patient_reg_number', 'status']);
        });

        Schema::create('treatment_plan_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('treatment_plan_id')->constrained()->cascadeOnDelete();
            $table->string('service_code', 20)->nullable();
            $table->string('description');
            $table->unsignedInteger('quantity')->default(1);
            $table->decimal('unit_cost', 10, 2)->default(0.00);
            $table->timestamps();

            $table->foreign('service_code')->references('service_code')->on('dental_services')->nullOnDelete();
            $table->index('treatment_plan_id');
        });

        Schema::create('post_op_instructions', function (Blueprint $table): void {
            $table->id();
            $table->string('patient_reg_number', 12);
            $table->foreignId('appointment_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title');
            $table->text('body');
            $table->string('issued_by')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('acknowledged_at')->nullable();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->index(['patient_reg_number', 'acknowledged_at']);
        });

        Schema::create('soap_templates', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('specialisation', 60)->nullable();
            $table->text('subjective');
            $table->text('objective');
            $table->text('assessment');
            $table->text('plan');
            $table->string('created_by')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('lab_cases', function (Blueprint $table): void {
            $table->id();
            $table->string('case_number', 30)->unique();
            $table->string('patient_reg_number', 12);
            $table->foreignId('appointment_id')->nullable()->constrained()->nullOnDelete();
            $table->string('lab_name');
            $table->string('case_type');
            $table->enum('status', ['pending', 'in_lab', 'ready', 'completed'])->default('pending');
            $table->date('due_date')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->index(['status', 'due_date']);
            $table->index(['patient_reg_number', 'status']);
        });

        Schema::create('canned_replies', function (Blueprint $table): void {
            $table->id();
            $table->string('title');
            $table->string('category', 60)->nullable();
            $table->text('body');
            $table->string('created_by')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('fee_estimates', function (Blueprint $table): void {
            $table->id();
            $table->string('patient_reg_number', 12);
            $table->string('title');
            $table->json('payload');
            $table->decimal('subtotal', 10, 2)->default(0.00);
            $table->decimal('insurance_estimate', 10, 2)->default(0.00);
            $table->decimal('patient_responsibility', 10, 2)->default(0.00);
            $table->string('created_by')->nullable();
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->index(['patient_reg_number', 'created_at']);
        });

        Schema::create('saved_report_views', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('report_type', 60);
            $table->json('filters')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'name', 'report_type'], 'saved_report_view_unique');
        });
    }

    /**
     * Reverse the workflow tables and added columns.
     */
    public function down(): void
    {
        Schema::dropIfExists('saved_report_views');
        Schema::dropIfExists('fee_estimates');
        Schema::dropIfExists('canned_replies');
        Schema::dropIfExists('lab_cases');
        Schema::dropIfExists('soap_templates');
        Schema::dropIfExists('post_op_instructions');
        Schema::dropIfExists('treatment_plan_items');
        Schema::dropIfExists('treatment_plans');
        Schema::dropIfExists('appointment_waitlist');

        Schema::table('conversations', function (Blueprint $table): void {
            $table->dropColumn(['priority', 'tags', 'sla_due_at']);
        });

        Schema::table('appointments', function (Blueprint $table): void {
            $table->dropColumn('checked_in_at');
        });
    }
};
