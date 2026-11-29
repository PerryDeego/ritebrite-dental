<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('roles')->insertOrIgnore([
            'slug' => 'dental_assistant',
            'name' => 'Dental Assistant',
            'is_clinical' => false,
            'is_system' => true,
            'permissions' => json_encode(['patients', 'appointments']),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('roles')->where('slug', 'dental_assistant')->delete();
    }
};
