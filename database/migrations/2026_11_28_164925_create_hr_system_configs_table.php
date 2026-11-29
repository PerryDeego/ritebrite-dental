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
        Schema::create('hr_system_configs', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
            $table->decimal('insurance_pct', 5, 2)->default(80.00);
            $table->decimal('patient_copay_pct', 5, 2)->default(20.00);
            $table->decimal('card_max_limit', 10, 2)->default(15000.00);
            $table->decimal('usd_to_jmd_rate', 8, 2)->default(156.25);
            $table->unsignedSmallInteger('reminder_lead_hrs')->default(48);
            $table->unsignedSmallInteger('recall_inactive_days')->default(180);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('hr_system_configs');
    }
};
