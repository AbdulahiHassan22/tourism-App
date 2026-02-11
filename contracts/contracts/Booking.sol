// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract BookingContract {
    struct Booking {
        uint id;
        string touristName;
        string service;
        uint amount;
        string paymentRef;
        bool confirmed;
        bool rejected;
        string rejectReason;
    }

    mapping(uint => Booking) public bookings;
    uint public bookingCount;

    event BookingConfirmed(uint id, string touristName, string paymentRef);
    event BookingRejected(uint id, string touristName, string paymentRef, string reason);

    function confirmBooking(
        string memory _touristName,
        string memory _service,
        uint _amount,
        string memory _paymentRef
    ) public {
        bookingCount++;
        bookings[bookingCount] = Booking(
            bookingCount,
            _touristName,
            _service,
            _amount,
            _paymentRef,
            true,
            false,
            ""
        );
        emit BookingConfirmed(bookingCount, _touristName, _paymentRef);
    }

    function rejectBooking(
        string memory _touristName,
        string memory _service,
        uint _amount,
        string memory _paymentRef,
        string memory _reason
    ) public {
        bookingCount++;
        bookings[bookingCount] = Booking(
            bookingCount,
            _touristName,
            _service,
            _amount,
            _paymentRef,
            false,
            true,
            _reason
        );
        emit BookingRejected(bookingCount, _touristName, _paymentRef, _reason);
    }
}
