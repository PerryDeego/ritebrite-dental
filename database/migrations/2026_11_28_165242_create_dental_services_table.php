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
        Schema::create('dental_services', function (Blueprint $table) {
            $table->string('service_code', 10)->primary();
            $table->string('service_name', 100);
            $table->enum('specialist_type', ['Dentist', 'Dental Surgeon', 'Orthodontist']);
            $table->decimal('base_cost', 10, 2);
            $table->enum('currency', ['JMD', 'USD'])->default('JMD');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('dental_services');
    }
};
