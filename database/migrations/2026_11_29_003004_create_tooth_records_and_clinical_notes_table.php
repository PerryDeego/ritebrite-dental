<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Per-tooth clinical status (Universal Adult 1-32)
        Schema::create('tooth_records', function (Blueprint $table) {
            $table->id();
            $table->string('patient_reg_number', 12);
            $table->unsignedTinyInteger('tooth_number'); // 1 to 32
            $table->enum('status', [
                'healthy',
                'caries',
                'filled',
                'root_canal',
                'crown',
                'implant',
                'braces_bracket',
                'extracted',
            ])->default('healthy');
            $table->string('surface', 20)->nullable(); // e.g., MO, MOD, Occlusal
            $table->string('notes', 255)->nullable();
            $table->string('updated_by_emp', 12)->nullable();
            $table->timestamps();

            $table->unique(['patient_reg_number', 'tooth_number']);
            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->foreign('updated_by_emp')->references('emp_number')->on('staff_members')->nullOnDelete();
        });

        // Structured Doctor SOAP Notes
        Schema::create('clinical_notes', function (Blueprint $table) {
            $table->id();
            $table->string('patient_reg_number', 12);
            $table->string('staff_emp_number', 12);
            $table->string('service_code', 10)->nullable();
            $table->text('subjective'); // Patient symptoms / complaint
            $table->text('objective');  // Clinical exam & X-ray findings
            $table->text('assessment'); // Diagnosis
            $table->text('plan');       // Treatment performed & next steps
            $table->timestamps();

            $table->foreign('patient_reg_number')->references('reg_number')->on('patients')->cascadeOnDelete();
            $table->foreign('staff_emp_number')->references('emp_number')->on('staff_members');
            $table->foreign('service_code')->references('service_code')->on('dental_services')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('clinical_notes');
        Schema::dropIfExists('tooth_records');
    }
};
