/// Student school bus and transport allocation details
class TransportDetail {
  final String routeNumber;
  final String routeName;
  final String busNumber;
  final String driverName;
  final String driverPhone;
  final String conductorName;
  final String pickupStop;
  final String pickupTime;
  final String dropStop;
  final String dropTime;

  const TransportDetail({
    required this.routeNumber,
    required this.routeName,
    required this.busNumber,
    required this.driverName,
    required this.driverPhone,
    this.conductorName = '',
    required this.pickupStop,
    required this.pickupTime,
    required this.dropStop,
    required this.dropTime,
  });

  factory TransportDetail.fromJson(Map<String, dynamic> json) {
    return TransportDetail(
      routeNumber: json['routeNumber']?.toString() ?? json['routeNo']?.toString() ?? 'Route 1',
      routeName: json['routeName']?.toString() ?? 'City Route',
      busNumber: json['busNumber']?.toString() ?? json['vehicleNumber']?.toString() ?? 'PB-02-XXXX',
      driverName: json['driverName']?.toString() ?? 'Staff Driver',
      driverPhone: json['driverPhone']?.toString() ?? json['driverMobile']?.toString() ?? '',
      conductorName: json['conductorName']?.toString() ?? '',
      pickupStop: json['pickupStop']?.toString() ?? 'Main Gate',
      pickupTime: json['pickupTime']?.toString() ?? '07:30 AM',
      dropStop: json['dropStop']?.toString() ?? 'Main Gate',
      dropTime: json['dropTime']?.toString() ?? '02:30 PM',
    );
  }

  Map<String, dynamic> toJson() => {
    'routeNumber': routeNumber,
    'routeName': routeName,
    'busNumber': busNumber,
    'driverName': driverName,
    'driverPhone': driverPhone,
    'conductorName': conductorName,
    'pickupStop': pickupStop,
    'pickupTime': pickupTime,
    'dropStop': dropStop,
    'dropTime': dropTime,
  };
}
