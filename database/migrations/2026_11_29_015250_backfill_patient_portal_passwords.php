<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

return new class extends Migration
{
    /**
     * Existing patient records need a temporary password before they can use
     * the self-service portal. Patients can change it after signing in.
     */
    public function up(): void
    {
        DB::table('patients')
            ->whereNotNull('email')
            ->whereNull('password')
            ->update(['password' => Hash::make('Patient@RiteBrite2026')]);
    }

    /**
     * Password hashes cannot be restored to their previous null state safely.
     */
    public function down(): void
    {
        // Intentionally left blank.
    }
};
