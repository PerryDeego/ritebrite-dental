<?php

namespace Database\Seeders;

use App\Models\AssistantKnowledge;
use Illuminate\Database\Seeder;

class AssistantKnowledgeSeeder extends Seeder
{
    public function run(): void
    {
        $entries = [
            [
                'question' => 'What are your opening hours?',
                'answer' => 'RiteBrite Dental Studio is open Monday to Friday from 8:00 AM to 5:00 PM and Saturday from 9:00 AM to 2:00 PM. We are closed on Sundays.',
                'keywords' => ['hours', 'open', 'opening', 'time', 'when'],
            ],
            [
                'question' => 'Where are you located?',
                'answer' => 'We are in Kingston, St. Andrew, Jamaica. Call us at 876-555-0142 for directions or help with transport.',
                'keywords' => ['location', 'address', 'where', 'kingston', 'directions'],
            ],
            [
                'question' => 'How do I book an appointment?',
                'answer' => 'Use the Book Online page to choose a treatment, specialist and time slot. If you already have a portal account, sign in and use Book appointment inside your portal.',
                'keywords' => ['book', 'appointment', 'schedule', 'visit', 'booking'],
            ],
            [
                'question' => 'Do you accept health cards?',
                'answer' => 'Yes. Health card coverage is calculated at checkout and shown on your receipt along with any remaining balance.',
                'keywords' => ['health', 'card', 'insurance', 'coverage', 'pay'],
            ],
            [
                'question' => 'What should I bring to my visit?',
                'answer' => 'Bring a valid photo ID, your health card if you have one, and a list of medications you currently take. Complete your intake form in the patient portal before the visit.',
                'keywords' => ['bring', 'id', 'prepare', 'intake', 'visit'],
            ],
            [
                'question' => 'Can I reschedule my appointment?',
                'answer' => 'Yes. Open your appointment confirmation link or sign in to the patient portal to confirm or reschedule, subject to specialist availability.',
                'keywords' => ['reschedule', 'change', 'confirm', 'link', 'cancel'],
            ],
        ];

        foreach ($entries as $entry) {
            AssistantKnowledge::updateOrCreate(
                ['question' => $entry['question']],
                $entry
            );
        }
    }
}
