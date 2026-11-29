<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 60)->unique();
            $table->string('name', 100);
            $table->boolean('is_clinical')->default(false);
            $table->boolean('is_system')->default(false); // Protects core 5 built-in roles from deletion
            $table->json('permissions')->nullable();      // e.g. ["patients.view", "appointments.manage"]
            $table->timestamps();
        });

        // Seed the 5 core RiteBrite roles into the dynamic roles table
        DB::table('roles')->insert([
            [
                'slug' => 'admin_hr',
                'name' => 'System Admin / HR',
                'is_clinical' => false,
                'is_system' => true,
                'permissions' => json_encode(['*']),
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'slug' => 'front_desk',
                'name' => 'Front Desk / Reception',
                'is_clinical' => false,
                'is_system' => true,
                'permissions' => json_encode(['patients', 'appointments', 'billing', 'notifications', 'reports']),
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'slug' => 'dentist',
                'name' => 'Dentist',
                'is_clinical' => true,
                'is_system' => true,
                'permissions' => json_encode(['patients', 'appointments', 'reports']),
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'slug' => 'dental_surgeon',
                'name' => 'Dental Surgeon',
                'is_clinical' => true,
                'is_system' => true,
                'permissions' => json_encode(['patients', 'appointments', 'reports']),
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'slug' => 'orthodontist',
                'name' => 'Orthodontist',
                'is_clinical' => true,
                'is_system' => true,
                'permissions' => json_encode(['patients', 'appointments', 'reports']),
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);

        // Convert users.role from rigid ENUM to flexible VARCHAR(60) FK -> roles.slug
        Schema::table('users', function (Blueprint $table) {
            $table->string('role', 60)->default('front_desk')->change();
            $table->foreign('role')->references('slug')->on('roles')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropForeign(['role']);
        });
        Schema::dropIfExists('roles');
    }
};
