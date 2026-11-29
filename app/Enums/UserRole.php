<?php

namespace App\Enums;

enum UserRole: string
{
    case AdminHr = 'admin_hr';
    case FrontDesk = 'front_desk';
    case Dentist = 'dentist';
    case DentalAssistant = 'dental_assistant';
    case DentalSurgeon = 'dental_surgeon';
    case Orthodontist = 'orthodontist';

    public function label(): string
    {
        return match ($this) {
            self::AdminHr => 'System Admin / HR',
            self::FrontDesk => 'Front Desk / Reception',
            self::Dentist => 'Dentist',
            self::DentalAssistant => 'Dentist Assistance',
            self::DentalSurgeon => 'Dental Surgeon',
            self::Orthodontist => 'Orthodontist',
        };
    }

    public function isClinical(): bool
    {
        return in_array($this, [
            self::Dentist,
            self::DentalSurgeon,
            self::Orthodontist,
        ], true);
    }
}
