<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('appointments', function (Blueprint $table) {
            $table->id();
            $table->string('patient_reg_number', 12);
            $table->string('staff_emp_number', 12);
            $table->string('service_code', 10);
            $table->dateTime('scheduled_at')->index();
            $table->enum('status', ['scheduled', 'completed', 'missed', 'cancelled'])->default('scheduled');
            $table->text('notes')->nullable();
            $table->timestamp('reminder_sent_at')->nullable();
            $table->timestamps();

            $table->unique(['staff_emp_number', 'scheduled_at'], 'unique_doctor_slot');
            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->foreign('staff_emp_number')->references('emp_number')->on('staff_members');
            $table->foreign('service_code')->references('service_code')->on('dental_services');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('appointments');
    }
};
