package in.sujathasalon.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import jakarta.annotation.PostConstruct;
import java.util.*;
@Service
public class SalonService {
 private final JdbcTemplate db; private final ObjectMapper json;
 public SalonService(JdbcTemplate db,ObjectMapper json){this.db=db;this.json=json;}
 @PostConstruct public void seed(){
  Integer n=db.queryForObject("SELECT COUNT(*) FROM salon_content WHERE content_key='main'",Integer.class);
  if(n==null||n==0){try(var in=getClass().getResourceAsStream("/static/data.json")){Map m=json.readValue(in,Map.class);db.update("INSERT INTO salon_content(content_key,content_json) VALUES('main',?)",json.writeValueAsString(m));}catch(Exception e){throw new IllegalStateException("Could not import initial data.json",e);}}
 }
 public Map content(){String raw=db.queryForObject("SELECT content_json FROM salon_content WHERE content_key='main'",String.class);try{return json.readValue(raw,Map.class);}catch(Exception e){throw new IllegalStateException("Stored salon content is invalid JSON.",e);}}
 public void merge(Map patch){Map all=content();all.putAll(patch);try{db.update("UPDATE salon_content SET content_json=? WHERE content_key='main'",json.writeValueAsString(all));}catch(Exception e){throw new RuntimeException(e);}}
 public List<Map<String,Object>> bookings(){List<Map<String,Object>> rows=db.queryForList("SELECT booking_id,customer_name,phone,makeup_type,event_details,additional_requirements,status,created_at FROM makeup_bookings ORDER BY created_at DESC");for(Map<String,Object> row:rows){Object raw=row.get("event_details");try{if(raw instanceof String)row.put("event_details",json.readValue((String)raw,Map.class));}catch(Exception e){row.put("event_details",Map.of());}}return rows;}
 public Map submit(Map<String,Object> p){
  String name=String.valueOf(p.getOrDefault("customerName","")).trim(),phone=String.valueOf(p.getOrDefault("phone","")).trim(),type=String.valueOf(p.getOrDefault("makeupType",""));
  String digits=phone.replaceAll("\\D","");
  if(name.length()<2||name.length()>100||digits.length()<10||digits.length()>15)throw new IllegalArgumentException("Please enter a valid name and phone number.");
  if(!List.of("Wedding Makeup","Engagement Makeup","Srimantham Makeup","Pre-Wedding Makeup","Other Occasion Makeup").contains(type))throw new IllegalArgumentException("Please select a valid makeup type.");
  Map details=(Map)p.getOrDefault("eventDetails",Map.of()); validateEvent(type,details);
  String id="MK-"+UUID.randomUUID().toString().replace("-","").substring(0,8).toUpperCase();
  try{db.update("INSERT INTO makeup_bookings(booking_id,customer_name,phone,phone_digits,makeup_type,event_details,additional_requirements,status) VALUES(?,?,?,?,?,?,?,'pending')",id,name,phone,digits,type,json.writeValueAsString(details),String.valueOf(p.getOrDefault("additionalRequirements","")));}
  catch(Exception e){throw new IllegalStateException("Could not save booking. Please try again.");}
  return Map.of("booking_id",id,"status","pending");
 }
 private void validateEvent(String type,Map d){
  if(type.equals("Wedding Makeup")){String selection=String.valueOf(d.getOrDefault("wedding_selection","both"));Map m=(Map)d.getOrDefault("muhurtham",Map.of()),r=(Map)d.getOrDefault("reception",Map.of());boolean needMuhurtham=selection.equals("muhurtham")||selection.equals("both");boolean needReception=selection.equals("reception")||selection.equals("both");if(!List.of("muhurtham","reception","both").contains(selection)||blank(d.get("venue"))||(needMuhurtham&&(blank(m.get("date"))||blank(m.get("time"))))||(needReception&&(blank(r.get("date"))||blank(r.get("time")))))throw new IllegalArgumentException("Please complete the selected wedding event date, time and shared venue.");}
  else if(blank(d.get("event_date"))||blank(d.get("event_time"))||blank(d.get("venue")))throw new IllegalArgumentException("Please complete the event date, time and venue.");
 }
 private boolean blank(Object o){return o==null||o.toString().isBlank();}
 public Map bookingStatus(String id,String phone){String digits=phone.replaceAll("\\D","");List<Map<String,Object>> rows=db.queryForList("SELECT booking_id,makeup_type,event_details,status,created_at FROM makeup_bookings WHERE UPPER(booking_id)=UPPER(?) AND phone_digits=?",id,digits);if(rows.isEmpty())return Map.of();Map<String,Object> row=rows.get(0);Object raw=row.get("event_details");try{if(raw instanceof String)row.put("event_details",json.readValue((String)raw,Map.class));}catch(Exception e){row.put("event_details",Map.of());}return row;}
 public Map updateBooking(String id,String status){if(!List.of("pending","approved","rejected").contains(status))throw new IllegalArgumentException("Invalid booking status.");int n=db.update("UPDATE makeup_bookings SET status=?,updated_at=CURRENT_TIMESTAMP WHERE booking_id=?",status,id);if(n==0)throw new IllegalArgumentException("Booking not found.");return Map.of("updated",true);}
}
