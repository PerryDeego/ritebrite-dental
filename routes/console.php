<?php

use App\Models\Appointment;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::call(function () {
    $dueAppointments = Appointment::with(['patient', 'doctor', 'service'])
        ->dueForReminder()
        ->get();

    foreach ($dueAppointments as $appt) {
        // Hook your SMS/Email provider here (e.g., Twilio / Mail::to($appt->patient->email))
        Log::info('RiteBrite 48-Hr Reminder Dispatched', [
            'appointment_id' => $appt->id,
            'patient' => $appt->patient->full_name,
            'phone' => $appt->patient->phone_number,
            'doctor' => $appt->doctor->full_name,
            'scheduled_at' => $appt->scheduled_at->toDateTimeString(),
        ]);

        $appt->markReminderSent();
    }
})->hourly()->name('ritebrite-dispatch-appointment-reminders')->withoutOverlapping();
