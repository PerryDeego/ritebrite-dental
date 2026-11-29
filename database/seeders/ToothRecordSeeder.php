<?php

namespace Database\Seeders;

use App\Models\ClinicalNote;
use App\Models\Patient;
use App\Models\StaffMember;
use App\Models\ToothRecord;
use Illuminate\Database\Seeder;

class ToothRecordSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $patients = Patient::orderBy('reg_number')->take(3)->get();

        if ($patients->isEmpty()) {
            return;
        }

        $dentist = StaffMember::where('specialisation', 'Dentist')->first();
        $surgeon = StaffMember::where('specialisation', 'Dental Surgeon')->first();
        $ortho = StaffMember::where('specialisation', 'Orthodontist')->first();

        // Patient 1: Restorative Fillings, Caries & Wisdom Tooth Extraction (Dentist)
        if ($p1 = $patients->get(0)) {
            $recordsP1 = [
                [
                    'tooth_number' => 1,
                    'status' => 'extracted',
                    'surface' => null,
                    'notes' => 'Impacted upper right third molar extracted cleanly.',
                ],
                [
                    'tooth_number' => 3,
                    'status' => 'filled',
                    'surface' => 'MO',
                    'notes' => 'Mesio-occlusal composite resin restoration.',
                ],
                [
                    'tooth_number' => 14,
                    'status' => 'caries',
                    'surface' => 'Occlusal',
                    'notes' => 'Early occlusal pit caries scheduled for next visit.',
                ],
                [
                    'tooth_number' => 19,
                    'status' => 'filled',
                    'surface' => 'DO',
                    'notes' => 'Disto-occlusal composite filling.',
                ],
            ];

            foreach ($recordsP1 as $rec) {
                ToothRecord::updateOrCreate(
                    [
                        'patient_reg_number' => $p1->reg_number,
                        'tooth_number' => $rec['tooth_number'],
                    ],
                    [
                        'status' => $rec['status'],
                        'surface' => $rec['surface'],
                        'notes' => $rec['notes'],
                        'updated_by_emp' => $dentist?->emp_number,
                    ]
                );
            }

            if ($dentist) {
                ClinicalNote::create([
                    'patient_reg_number' => $p1->reg_number,
                    'staff_emp_number' => $dentist->emp_number,
                    'service_code' => 'SRV-02',
                    'subjective' => 'Patient presented for routine prophylaxis and mild cold sensitivity on upper right quadrant.',
                    'objective' => 'Supragingival calculus removed. Bitewing radiograph shows intact MO composite on #3 and incipient occlusal caries on #14.',
                    'assessment' => 'Mild generalized gingivitis; incipient dentinal caries on tooth #14.',
                    'plan' => 'Completed full ultrasonic scaling and polishing. Booked composite restoration for tooth #14; noted Penicillin allergy.',
                ]);
            }
        }

        // Patient 2: Endodontic Root Canal, Porcelain Crown & Implant (Dental Surgeon)
        if ($p2 = $patients->get(1)) {
            $recordsP2 = [
                [
                    'tooth_number' => 8,
                    'status' => 'crown',
                    'surface' => 'Full',
                    'notes' => 'Full-coverage zirconia crown seated and adjusted.',
                ],
                [
                    'tooth_number' => 30,
                    'status' => 'root_canal',
                    'surface' => 'MOD',
                    'notes' => '3-canal endodontic therapy completed; gutta-percha obturation.',
                ],
                [
                    'tooth_number' => 18,
                    'status' => 'implant',
                    'surface' => null,
                    'notes' => 'Titanium endosseous implant osseointegrated.',
                ],
            ];

            foreach ($recordsP2 as $rec) {
                ToothRecord::updateOrCreate(
                    [
                        'patient_reg_number' => $p2->reg_number,
                        'tooth_number' => $rec['tooth_number'],
                    ],
                    [
                        'status' => $rec['status'],
                        'surface' => $rec['surface'],
                        'notes' => $rec['notes'],
                        'updated_by_emp' => $surgeon?->emp_number,
                    ]
                );
            }

            if ($surgeon) {
                ClinicalNote::create([
                    'patient_reg_number' => $p2->reg_number,
                    'staff_emp_number' => $surgeon->emp_number,
                    'service_code' => 'SRV-08',
                    'subjective' => 'Patient reported throbbing pain on lower right molar (#30) aggravated by biting.',
                    'objective' => 'Periapical X-ray revealed periapical radiolucency at distal root of #30; positive percussion test.',
                    'assessment' => 'Irreversible pulpitis with symptomatic apical periodontitis on tooth #30.',
                    'plan' => 'Completed single-visit root canal therapy under local anesthesia. Temporized access cavity; schedule crown preparation in 2 weeks.',
                ]);
            }
        }

        // Patient 3: Active Orthodontic Braces Arch (Orthodontist)
        if ($p3 = $patients->get(2)) {
            $bracesTeeth = array_merge(range(6, 11), range(22, 27));

            foreach ($bracesTeeth as $toothNum) {
                ToothRecord::updateOrCreate(
                    [
                        'patient_reg_number' => $p3->reg_number,
                        'tooth_number' => $toothNum,
                    ],
                    [
                        'status' => 'braces_bracket',
                        'surface' => 'Facial',
                        'notes' => 'Ceramic self-ligating bracket bonded; 0.016 NiTi archwire.',
                        'updated_by_emp' => $ortho?->emp_number,
                    ]
                );
            }

            if ($ortho) {
                ClinicalNote::create([
                    'patient_reg_number' => $p3->reg_number,
                    'staff_emp_number' => $ortho->emp_number,
                    'service_code' => 'SRV-14',
                    'subjective' => 'Returning for scheduled orthodontic wire adjustment; no bracket debonding reported.',
                    'objective' => 'Upper and lower anterior crowding improving; oral hygiene satisfactory around brackets #6-#11 and #22-#27.',
                    'assessment' => 'Class I malocclusion with anterior crowding — responding well to fixed appliance therapy.',
                    'plan' => 'Replaced elastomeric ligatures and stepped up to 0.018 NiTi archwire. Review in 4 weeks; use latex-free elastics due to Latex allergy.',
                ]);
            }
        }
    }
}
