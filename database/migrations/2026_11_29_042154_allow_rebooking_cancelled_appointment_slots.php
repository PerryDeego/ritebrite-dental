<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Allow a cancelled appointment to release its practitioner slot for a waitlisted patient.
     */
    public function up(): void
    {
        Schema::table('appointments', function (Blueprint $table): void {
            // MySQL needs a non-unique supporting index for the practitioner foreign key.
            $table->index('staff_emp_number', 'appointments_staff_emp_number_index');
            $table->dropUnique('unique_doctor_slot');
            $table->unique(['staff_emp_number', 'scheduled_at', 'status'], 'unique_doctor_slot');
        });
    }

    /**
     * Restore the original slot constraint. Rollback requires cancelled rows to have unique slots.
     */
    public function down(): void
    {
        Schema::table('appointments', function (Blueprint $table): void {
            $table->dropUnique('unique_doctor_slot');
            $table->unique(['staff_emp_number', 'scheduled_at'], 'unique_doctor_slot');
            $table->dropIndex('appointments_staff_emp_number_index');
        });
    }
};
