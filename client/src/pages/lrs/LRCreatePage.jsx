import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import LRListPage from './LRListPage';
import CreateLRModal from './CreateLRModal';

export const LRCreatePage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const bookingId = searchParams.get('bookingId');

  return (
    <>
      <LRListPage />
      <CreateLRModal
        isOpen={true}
        initialBookingId={bookingId}
        onClose={() => navigate('/lrs')}
        onLRCreated={() => navigate('/lrs')}
      />
    </>
  );
};

export default LRCreatePage;
