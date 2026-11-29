<?php

namespace Tests\Feature;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\User;
use Database\Seeders\RiteBriteSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardChartsTest extends TestCase
{
    use RefreshDatabase;

    public function test_clinical_dashboard_returns_chart_data_scoped_to_the_doctor(): void
    {
        $this->seed(RiteBriteSeeder::class);
        $doctor = User::where('username', 'dr.williams')->firstOrFail();
        $otherDoctor = User::where('username', 'dr.reid')->firstOrFail();
        $empNumber = $doctor->staffMember->emp_number;

        Appointment::factory()->create([
            'staff_emp_number' => $empNumber,
            'service_code' => 'SRV-02',
            'scheduled_at' => now()->subDay()->setTime(9, 0),
            'status' => AppointmentStatus::Completed,
        ]);
        Appointment::factory()->create([
            'staff_emp_number' => $empNumber,
            'service_code' => 'SRV-02',
            'scheduled_at' => now()->subDay()->setTime(9, 30),
            'status' => AppointmentStatus::Completed,
        ]);
        Appointment::factory()->create([
            'staff_emp_number' => $empNumber,
            'service_code' => 'SRV-02',
            'scheduled_at' => now()->setTime(10, 0),
        ]);
        Appointment::factory()->create([
            'staff_emp_number' => $empNumber,
            'service_code' => 'SRV-03',
            'scheduled_at' => now()->subDays(3)->setTime(11, 0),
            'status' => AppointmentStatus::Completed,
        ]);
        Appointment::factory()->create([
            'staff_emp_number' => $empNumber,
            'service_code' => 'SRV-04',
            'scheduled_at' => now()->subDays(10)->setTime(12, 0),
            'status' => AppointmentStatus::Completed,
        ]);
        Appointment::factory()->create([
            'staff_emp_number' => $otherDoctor->staffMember->emp_number,
            'service_code' => 'SRV-02',
            'scheduled_at' => now()->subDay()->setTime(13, 0),
            'status' => AppointmentStatus::Completed,
        ]);

        $token = $this->postJson('/api/v1/auth/login', [
            'username' => 'dr.williams',
            'password' => 'Doc@RiteBrite2026',
        ])->json('token');

        $response = $this->withToken($token)
            ->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('mode', 'clinical')
            ->assertJsonPath('kpis.todays_visits', 1)
            ->assertJsonPath('kpis.pending_today', 1);

        $this->assertCount(7, $response->json('weekly_visits'));
        $this->assertSame(now()->toDateString(), $response->json('weekly_visits.6.date'));
        $this->assertSame(1, $response->json('weekly_visits.6.visits'));
        $this->assertSame(2, $response->json('weekly_visits.5.visits'));
        $this->assertSame(1, $response->json('weekly_visits.3.visits'));
        $this->assertSame('Cleaning', $response->json('service_mix.0.service'));
        $this->assertSame(3, $response->json('service_mix.0.visits'));
    }

    public function test_operational_dashboard_does_not_expose_doctor_chart_data(): void
    {
        $this->seed(RiteBriteSeeder::class);

        $token = $this->postJson('/api/v1/auth/login', [
            'username' => 'admin',
            'password' => 'Admin@RiteBrite2026',
        ])->json('token');

        $response = $this->withToken($token)
            ->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('mode', 'operational');

        $this->assertArrayNotHasKey('weekly_visits', $response->json());
        $this->assertArrayNotHasKey('service_mix', $response->json());
    }
}
