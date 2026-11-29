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
        Schema::create('patients', function (Blueprint $table) {
            $table->unsignedInteger('reg_seq')->unique();
            $table->string('reg_number', 12)->primary();
            $table->string('first_name', 60);
            $table->string('last_name', 60);
            $table->string('email', 120)->nullable();
            $table->string('phone_number', 25);
            $table->date('date_of_birth');
            $table->string('gender', 20)->nullable();
            $table->text('address');
            $table->string('city', 60)->nullable();
            $table->string('state', 60)->nullable();
            $table->string('zip_code', 20)->nullable();
            $table->text('allergies')->nullable();
            $table->string('last_treatment', 100)->nullable();
            $table->date('last_appt_date')->nullable()->index();
            $table->date('next_appt_date')->nullable()->index();
            $table->decimal('card_balance', 10, 2)->default(15000.00);
            $table->decimal('outstanding_balance', 10, 2)->default(0.00)->index();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('patients');
    }
};
