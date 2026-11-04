import React from 'react';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../../components/layout/AppLayout';
import CreateBookingModal from './CreateBookingModal';

export const BookingCreatePage = () => {
  const navigate = useNavigate();

  return (
    <AppLayout>
      <CreateBookingModal
        isOpen={true}
        onClose={() => navigate('/bookings')}
        onBookingCreated={() => navigate('/bookings')}
      />
    </AppLayout>
  );
};

export default BookingCreatePage;
