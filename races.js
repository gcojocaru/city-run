// The races on the season calendar (season.js): real races on the dates of their next editions, and the training
// park's own races, which come round every week and every month. Each race gives its distances (keys of DISTANCES
// in season.js) and, per distance, its course: 'park' for the training park, the path of a GPX file in courses/,
// or null while its course is still to be added. Dates are checked against `source` and need a new entry when an
// edition is run; a race keeps its id from year to year.

export const RACES = [
  { id:'chisinau', name:'Chișinău International Marathon', city:'Chișinău', lat:47.0245, lon:28.8323,
    site:'https://marathon.md/en', source:'https://marathon.md/en', dates:['2027-09-26'],
    courses:{ '5k':null, '10k':null, half:null, marathon:null } },
  { id:'bucharest-half', name:'Bucharest International Half Marathon', city:'Bucharest', lat:44.4268, lon:26.1025,
    site:'https://www.timeoutdoors.com/events/bucharest-international-half-marathon-1',
    source:'https://www.timeoutdoors.com/events/bucharest-international-half-marathon-1', dates:['2027-04-25'],
    courses:{ half:null } },
  { id:'prague-half', name:'Prague Half Marathon', city:'Prague', lat:50.0875, lon:14.4213,
    site:'https://www.inyourpocket.com/czech-republic/prague/events/prague-half-marathon',
    source:'https://www.inyourpocket.com/czech-republic/prague/events/prague-half-marathon', dates:['2027-04-03'],
    courses:{ half:null } },
  { id:'berlin-half', name:'Berlin Half Marathon', city:'Berlin', lat:52.5163, lon:13.3777,
    site:'https://www.finishers.com/en/event/berlin-half-marathon', source:'https://www.finishers.com/en/event/berlin-half-marathon',
    dates:['2027-04-04'], courses:{ half:null } },
  { id:'tokyo', name:'Tokyo Marathon', city:'Tokyo', lat:35.6895, lon:139.6917,
    site:'https://www.marathon.tokyo/en/', source:'https://therunningchannel.com/world-marathon-majors-2027/', dates:['2027-03-07'],
    courses:{ marathon:null } },
  { id:'rome', name:'Rome Marathon', city:'Rome', lat:41.8925, lon:12.4853,
    site:'https://www.runromethemarathon.com/', source:'https://rundida.com/marathon/2027/', dates:['2027-03-14'], courses:{ marathon:null } },
  { id:'barcelona', name:'Barcelona Marathon', city:'Barcelona', lat:41.3713, lon:2.1517,
    site:'https://www.zurichmaratobarcelona.es/en/', source:'https://rundida.com/marathon/2027/', dates:['2027-03-14'], courses:{ marathon:null } },
  { id:'paris', name:'Paris Marathon', city:'Paris', lat:48.8738, lon:2.2950,
    site:'https://www.schneiderelectricparismarathon.com/en/', source:'https://rundida.com/marathon/2027/', dates:['2027-04-04'], courses:{ marathon:null } },
  { id:'vienna', name:'Vienna City Marathon', city:'Vienna', lat:48.2082, lon:16.3738,
    site:'https://www.vienna-marathon.com/', source:'https://rundida.com/marathon/2027/', dates:['2027-04-18'], courses:{ marathon:null } },
  { id:'boston', name:'Boston Marathon', city:'Boston', lat:42.3497, lon:-71.0784,
    site:'https://www.baa.org/', source:'https://therunningchannel.com/world-marathon-majors-2027/', dates:['2027-04-19'], courses:{ marathon:null } },
  { id:'london', name:'London Marathon', city:'London', lat:51.5045, lon:-0.1300,
    site:'https://www.tcslondonmarathon.com/', source:'https://therunningchannel.com/world-marathon-majors-2027/', dates:['2027-04-25'], courses:{ marathon:null } },
  { id:'berlin', name:'Berlin Marathon', city:'Berlin', lat:52.5163, lon:13.3777,
    site:'https://www.bmw-berlin-marathon.com/en/', source:'https://therunningchannel.com/world-marathon-majors-2027/', dates:['2027-09-26'], courses:{ marathon:null } },
  { id:'chicago', name:'Chicago Marathon', city:'Chicago', lat:41.8758, lon:-87.6189,
    site:'https://www.chicagomarathon.com/', source:'https://therunningchannel.com/world-marathon-majors-2027/', dates:['2027-10-10'], courses:{ marathon:null } },
  { id:'amsterdam', name:'Amsterdam Marathon', city:'Amsterdam', lat:52.3434, lon:4.8547,
    site:'https://www.tcsamsterdammarathon.eu/en/', source:'https://rundida.com/marathon/2027/', dates:['2027-10-31'], courses:{ marathon:null } },
  { id:'new-york', name:'New York City Marathon', city:'New York', lat:40.7736, lon:-73.9712,
    site:'https://www.nyrr.org/tcsnycmarathon', source:'https://therunningchannel.com/world-marathon-majors-2027/', dates:['2027-11-07'], courses:{ marathon:null } },
  { id:'valencia', name:'Valencia Marathon', city:'Valencia', lat:39.4555, lon:-0.3536,
    site:'https://www.valenciaciudaddelrunning.com/en/marathon/', source:'https://rundida.com/marathon/2027/', dates:['2027-12-05'], courses:{ marathon:null } },
];

// The training park's own races: a 5 km every Saturday (weekday 6) and a 10 km on the first Sunday of each month.
export const PARK_RACES = [
  { id:'park-5k', name:'Training Park 5K', city:'Training park', distance:'5k', weekday:6 },
  { id:'park-10k', name:'Training Park 10K', city:'Training park', distance:'10k', weekday:0, monthly:true },
];
