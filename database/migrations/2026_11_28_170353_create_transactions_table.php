<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('transactions', function (Blueprint $table) {
            $table->unsignedInteger('receipt_seq')->unique();
            $table->string('receipt_number', 16)->primary();
            $table->string('patient_reg_number', 12);
            $table->string('staff_emp_number', 12);
            $table->foreignId('appointment_id')->nullable()->constrained('appointments')->nullOnDelete();
            $table->string('service_code', 10);
            $table->decimal('amount_charged', 10, 2);
            $table->decimal('insurance_covered', 10, 2)->default(0.00);
            $table->decimal('patient_paid', 10, 2);
            $table->decimal('balance_remaining', 10, 2)->default(0.00);
            $table->string('payment_method', 30)->default('cash');
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients');
            $table->foreign('staff_emp_number')->references('emp_number')->on('staff_members');
            $table->foreign('service_code')->references('service_code')->on('dental_services');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('transactions');
    }
};
