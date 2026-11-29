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
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'username')) {
                $table->string('username', 60)->unique()->after('id');
            }

            if (! Schema::hasColumn('users', 'role')) {
                $table->enum('role', [
                    'admin_hr',
                    'front_desk',
                    'dentist',
                    'dental_surgeon',
                    'orthodontist',
                ])->default('front_desk')->after('password');
            }

            if (! Schema::hasColumn('users', 'failed_attempts')) {
                $table->unsignedTinyInteger('failed_attempts')->default(0)->after('role');
            }

            if (! Schema::hasColumn('users', 'lockout_time')) {
                $table->boolean('is_locked')->default(false)->after('failed_attempts');
            }

        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['username', 'role', 'failed_attempts', 'is_locked']);
        });
    }
};
