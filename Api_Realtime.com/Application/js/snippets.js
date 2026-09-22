/**
 * @param date1
 * @param date2
 * @param {string} returnType year/day/hour/min or y/d/h/m
 * @returns {number}
 */
function getDateDiff(date1, date2, returnType) {
    var regex = /(\d{1,2})-(\d{1,2})-(\d{4})(?:;?(\d{2}):(\d{2})(:(\d{2}))?)?/;
    var dateArray = regex.exec(date1);
    if (dateArray[4] == undefined) {
        dateArray[4] = 12;
        dateArray[5] = 0;
        dateArray[6] = 0;
    }
    if (dateArray[6] == undefined) {
        dateArray[6] = 0;
    }
    var dDate1 = new Date(
        (+dateArray[3]),
        (+dateArray[2]) - 1, // Careful, month starts at 0!
        (+dateArray[1]),
        (+dateArray[4]),
        (+dateArray[5]),
        (+dateArray[6])
    );
    var dDate1UTC = Date.UTC(
        (+dateArray[3]),
        (+dateArray[2]) - 1, // Careful, month starts at 0!
        (+dateArray[1]),
        (+dateArray[4]),
        (+dateArray[5]),
        (+dateArray[6])
    );

    dateArray = regex.exec(date2);
    if (dateArray[4] == undefined) {
        dateArray[4] = 12;
        dateArray[5] = 0;
    }
    if (dateArray[6] == undefined) {
        dateArray[6] = 0;
    }
    var dDate2 = new Date(
        (+dateArray[3]),
        (+dateArray[2]) - 1, // Careful, month starts at 0!
        (+dateArray[1]),
        (+dateArray[4]),
        (+dateArray[5]),
        (+dateArray[6])
    );
    var dDate2UTC = Date.UTC(
        (+dateArray[3]),
        (+dateArray[2]) - 1, // Careful, month starts at 0!
        (+dateArray[1]),
        (+dateArray[4]),
        (+dateArray[5]),
        (+dateArray[6])
    );
    var _MS_PER_DAY = 1000 * 60 * 60 * 24;
    var _MS_PER_HOUR = 1000 * 60 * 60;
    var _MS_PER_MIN = 1000 * 60;
    //var utc1 = Date.UTC(dDate1.getFullYear(), dDate1.getMonth(), dDate1.getDate());
    //var utc2 = Date.UTC(dDate2.getFullYear(), dDate2.getMonth(), dDate2.getDate());

    //console.log(dateArray,dDate1,dDate2);
    var diff;
    switch (returnType) {
        case 'year':
        case 'y':
            diff = dDate1.getFullYear() - dDate2.getFullYear();
            var m = dDate1.getMonth() - dDate2.getMonth();
            if (m < 0 || (m === 0 && dDate1.getDate() < dDate2.getDate())) {
                diff--;
            }
            break;
        case 'day':
        case 'd':
            diff = Math.floor((dDate1UTC - dDate2UTC) / _MS_PER_DAY);
            break;
        case 'hour':
        case 'h':
            diff = Math.floor((dDate1UTC - dDate2UTC) / _MS_PER_HOUR);
            break;
        case 'min':
        case 'm':
            diff = Math.floor((dDate1UTC - dDate2UTC) / _MS_PER_MIN);
            break;
    }
    return diff;
}

/**
 *
 * @param {String} timePoint_1
 * @param {String} timePoint_2
 * @param {String} returnType Either 'h', 'm' or 's' to specify whether the difference should be return in hours, minutes or seconds.
 * @returns {Date}
 */
function getTimeDiff(timePoint_1, timePoint_2, returnType) {
    var split_1 = timePoint_1.split(':');
    var split_2 = timePoint_2.split(':');
    var date1 = new Date(0, 0, 0, split_1[0], split_1[1]);
    var date2 = new Date(0, 0, 0, split_2[0], split_2[1]);
    var timeDifference = new Date(date1 - date2);

    var _MS_PER_HOUR = 1000 * 60 * 60;
    var _MS_PER_MIN = 1000 * 60;
    var _MS_PER_SEC = 1000;

    var diff;

    switch (returnType) {
        case 'hour':
        case 'h':
            diff = Math.floor(timeDifference / _MS_PER_HOUR);
            break;
        case 'min':
        case 'm':
            diff = Math.floor(timeDifference / _MS_PER_MIN);
            break;
        case 'sec':
        case 's':
        default:
            diff = Math.floor(timeDifference / _MS_PER_SEC);
            break;
    }
    return diff;
}