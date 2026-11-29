<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add the authenticated patient portal as a first-class assistant channel.
     */
    public function up(): void
    {
        Schema::table('conversations', function (Blueprint $table): void {
            $table->enum('source', ['website', 'messenger', 'staff', 'patient'])
                ->default('website')
                ->change();
        });

        Schema::table('conversation_messages', function (Blueprint $table): void {
            $table->enum('sender_type', ['visitor', 'patient', 'assistant', 'staff', 'messenger'])
                ->change();
        });

        Schema::table('assistant_queries', function (Blueprint $table): void {
            $table->enum('requester_type', ['visitor', 'staff', 'patient'])
                ->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('assistant_queries')->where('requester_type', 'patient')->update(['requester_type' => 'visitor']);
        DB::table('conversation_messages')->where('sender_type', 'patient')->update(['sender_type' => 'visitor']);
        DB::table('conversations')->where('source', 'patient')->update(['source' => 'website']);

        Schema::table('assistant_queries', function (Blueprint $table): void {
            $table->enum('requester_type', ['visitor', 'staff'])->change();
        });

        Schema::table('conversation_messages', function (Blueprint $table): void {
            $table->enum('sender_type', ['visitor', 'assistant', 'staff', 'messenger'])->change();
        });

        Schema::table('conversations', function (Blueprint $table): void {
            $table->enum('source', ['website', 'messenger', 'staff'])
                ->default('website')
                ->change();
        });
    }
};
