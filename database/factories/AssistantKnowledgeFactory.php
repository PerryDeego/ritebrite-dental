<?php

namespace Database\Factories;

use App\Models\AssistantKnowledge;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AssistantKnowledge>
 */
class AssistantKnowledgeFactory extends Factory
{
    public function definition(): array
    {
        return [
            'question' => 'What are your opening hours?',
            'answer' => 'We are open Monday to Friday, 8:00 AM to 5:00 PM, and Saturday 9:00 AM to 2:00 PM.',
            'keywords' => ['hours', 'open', 'opening'],
            'is_active' => true,
        ];
    }
}
