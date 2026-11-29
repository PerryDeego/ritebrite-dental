<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AuditLog>
 */
class AuditLogFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'action' => fake()->randomElement(['LOGIN_SUCCESS', 'RECORD_UPDATED', 'TOKEN_REVOKED']),
            'target_entity' => fake()->optional()->randomElement(['users', 'patients', 'appointments']),
            'target_id' => (string) fake()->numberBetween(1, 1000),
            'ip_address' => fake()->ipv4(),
            'metadata' => [],
            'created_at' => now(),
        ];
    }
}
